// Phase 2 "depth" (BRIEF §5–8, §13): houses and souls; knots and the re-tie penalty; the watching Eleni; the five
// mythic guards; Waking Cost; power by knots; the starving Line; Mother's Lessons; obelisks and Sabotage; Soul Thieves;
// Threat Sense; the top-down view; the win and loss conditions that depend on them. The game (src/game/game.ts) calls
// this once a frame and reads back prompts, modifiers and checks; the Line burning crossers lives in enemies.ts.
import * as THREE from "three";
import type { GuardKind } from "../fx/figures";
import { createMythicFx, MYTHIC, ELEMENT, glowOf, KINDS } from "../fx/mythic";
import { createGuards, GUARDS, type Guard } from "./guards";
import { createLamps } from "./lamps";
import { createHouses, type House } from "./houses";
import { createObelisks } from "./obelisks";
import { createThreat, createTopDown, type Mark } from "./threat";
import { NAMES, type EleniSystem, type Eleni } from "./enemies";
import { keyName, type Input } from "./input";
import type { Nav } from "./nav";
import type { LinePlay } from "./lineplay";
import type { Hud, Marker } from "./hud";
import type { GameAudio } from "./audio";
import type { Settings } from "./settings";
import type { Player } from "./player";
import type { Controller } from "./controller";

export interface Mods {
  damage: number; speed: number; repair: number; reload: number; regenDelay: number; regen: number; hurt: number;
  head: number; burn: number; thread: number; guardHp: number; nestlings: number; stamina: number; eye: boolean; rage: boolean;
}
const BASE: Mods = { damage: 1, speed: 1, repair: 1, reload: 1, regenDelay: 5, regen: 1, hurt: 1, head: 1, burn: 1, thread: 0, guardHp: 1, nestlings: 2, stamina: 1, eye: false, rage: false };

interface Lesson { id: string; name: string; text: string; apply(m: Mods): void }
// Mother's Lessons (BRIEF §5): Valin's voice, remembered at each knot. Pick one of three; each once a run.
const LESSONS: Lesson[] = [
  { id: "grip", name: "Mother's Grip", text: "Repair the Line 50% faster.", apply: (m) => { m.repair *= 0.67; } },
  { id: "eye", name: "Mother's Eye", text: "A Severer that sets out to cut glows through walls for 3 seconds.", apply: (m) => { m.eye = true; } },
  { id: "rage", name: "Mother's Rage", text: "+20% damage while the Line is damaged.", apply: (m) => { m.rage = true; } },
  { id: "hum", name: "Mother's Hum", text: "Health returns after 3 seconds, not 5, and half again as fast.", apply: (m) => { m.regenDelay = 3; m.regen *= 1.5; } },
  { id: "stride", name: "Mother's Stride", text: "Move 12% faster.", apply: (m) => { m.speed *= 1.12; } },
  { id: "patience", name: "Mother's Patience", text: "Reload 35% faster.", apply: (m) => { m.reload *= 0.65; } },
  { id: "shield", name: "Mother's Shield", text: "Your guards stand with 35% more health.", apply: (m) => { m.guardHp *= 1.35; } },
  { id: "harvest", name: "Mother's Harvest", text: "Each fallen Eleni gives one more Thread.", apply: (m) => { m.thread += 1; } },
  { id: "fire", name: "Mother's Fire", text: "The Line burns the Eleni that cross it twice as hard.", apply: (m) => { m.burn *= 2; } },
  { id: "breath", name: "Mother's Breath", text: "Sprint half as long again.", apply: (m) => { m.stamina *= 0.67; } },
  { id: "lullaby", name: "Mother's Lullaby", text: "Each knot wakes one Nestling fewer.", apply: (m) => { m.nestlings = Math.max(0, m.nestlings - 1); } },
  { id: "aim", name: "Mother's Aim", text: "Headshots strike 25% harder.", apply: (m) => { m.head *= 1.25; } },
];

export interface DepthCtx {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; nav: Nav; line: () => LinePlay; eleni: EleniSystem;
  hud: Hud; audio: GameAudio; input: Input; settings: Settings; pos: THREE.Vector3; player: Player; ctl: Controller;
  grade: { uniforms: Record<string, THREE.IUniform> }; atmos: { mat: THREE.ShaderMaterial };
  run: { t: number; thread: number; hp: number };
  say(id: string, line?: string, who?: string, fake?: boolean): void;
  toast(title: string, sub?: string): void;
  feed(text: string): void;
  unlock(id: string): void;
  heal(n: number): void;
  shake(k: number): void;
  onKill(e: Eleni, by: GuardKind | null): void;
  /** A house was sealed for the first time this tie (not a re-tie): its family may step out. */
  sealed?(h: House): void;
}

export async function createDepth(c: DepthCtx) {
  const { scene, nav, eleni, hud, audio, input, run } = c;
  const fx = createMythicFx(scene);
  const houses = createHouses(scene, nav.H, c.line);
  // The lamp-stands the knots are tied to (src/game/lamps.ts): one at each house's knot spot.
  const lamps = await createLamps(c.renderer, scene, houses.list.map((h) => ({ pos: h.spot, face: h.face })), nav.H);
  const obelisks = createObelisks(scene, nav);
  const threat = createThreat(scene, nav.H);
  const top = createTopDown(scene);
  const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  const guardUp = (h: House) => !!h.guard && h.guard.state !== "dead";

  const st = {
    lastKnot: 0, ties: 0, nyota: false, weakT: 0, starving: 0, warned: false, starved: false, scorchT: 20,
    watchCd: 50, thiefCd: 95, everSealed: false, cutsT: 0, stumbleT: 4, guardsSet: 0, kinds: new Set<GuardKind>(),
    cards: null as null | { kind: "guard" | "lesson"; n: number; house?: House | null; pick(i: number): void; t: number; at?: number; paint?: () => void },
    lessonsDue: 0, taken: new Set<string>(), knotting: null as null | { h: House; t: number; cost: number },
    sabHold: 0, later: [] as Array<{ t: number; fn: () => void }>, mods: { ...BASE } as Mods, eyeT: new Map<number, number>(),
    healT: 25, baseDensity: -1, baseVig: -1, firstTieSaid: false, baseAway: null as THREE.Color | null, baseSat: -1,
  };
  const STARVE_FOG = new THREE.Color("#1c1424");

  const guards = await createGuards(c.renderer, scene, nav, fx, {
    hit(e, n, g, o = {}) {
      if (o.slow) eleni.slow(e, 0.5, o.slow);
      if (o.stun) eleni.stun(e, o.stun);
      const died = eleni.damage(e, n, o.push);
      if (died) { fx.kill(g.kind, e.pos); c.onKill(e, g.kind); }
      return died;
    },
    heal: (n) => c.heal(n),
    knotThreat(id) { const h = houses.get(id); return !!h && (run.t - h.hitT < 3 || eleni.list.some((e) => e.house === id && e.mode === "siege" && e.state !== "dead" && flat(e.pos, h.spot) < 10)); },
    nearestFreeKnot(from, except) {
      let b: House | null = null, bd = 1e9;
      for (const h of houses.list) if (h.id !== except && houses.up(h) && !guardUp(h)) { const d = flat(h.spot, from); if (d < bd) { bd = d; b = h; } }
      return b ? { house: b.id, pos: b.spot, face: b.face } : null;
    },
    shake: (k) => c.shake(k),
    say: (id, line) => c.say(id, line),
  });

  eleni.link({
    guards: () => guards.targets(),
    damageGuard: (g, n, from) => guards.damage(g as Guard, n, from),
    knot: (id) => { const h = houses.get(id); if (!h) return null; const g = guardUp(h) ? h.guard! : null; return { pos: h.spot, guard: g ? { g, pos: g.pos } : null, up: houses.up(h) }; },
    damageKnot: (id, n) => { const h = houses.get(id); if (h && houses.damage(h, n, run.t)) knotBroken(h); },
    obelisks: () => obelisks.info(),
    burnK: () => st.mods.burn,
  });

  // ---------------------------------------------------------------- events

  const knotBroken = (h: House) => {
    audio.crying(1.2); c.shake(0.4);
    c.toast("A knot is broken", `${h.name} · re-tie it for double Thread`);
    c.feed(`✕ The knot at ${h.name} is broken`);
    c.say(`breach-${h.id}-${h.ties}`, "A line has been breached. The voices of the fallen cry out for help.", "Griot");
    for (const e of eleni.list) if (e.house === h.id && e.mode === "siege") { e.mode = "free"; e.house = null; }
    // An Ngome whose knot fell walks to the nearest knot without a guard (BRIEF §6).
    if (h.guard && h.guard.state !== "dead" && h.guard.kind === "ngome") {
      const to = guards.list.length ? houses.list.filter((q) => q.id !== h.id && houses.up(q) && !guardUp(q)).sort((a, b) => flat(a.spot, h.spot) - flat(b.spot, h.spot))[0] : null;
      if (to) { guards.rehome(h.guard, to.id, to.spot, to.face); to.guard = h.guard; h.guard = null; }
    }
  };

  const closeCards = () => { st.cards = null; hud.cards(null); hud.carousel(null); };

  const openLessons = () => {
    const pool = LESSONS.filter((l) => !st.taken.has(l.id));
    if (!pool.length) { st.lessonsDue = 0; return; }
    const pick: Lesson[] = [];
    while (pick.length < 3 && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    const choose = (i: number) => {
      const l = pick[i]; if (!l) return;
      st.taken.add(l.id); l.apply(st.mods); st.lessonsDue = Math.max(0, st.lessonsDue - 1);
      audio.ui(); c.toast(l.name, l.text); closeCards();
    };
    st.cards = { kind: "lesson", n: pick.length, pick: choose, t: 0 };
    hud.cards("A Mother's Lesson", "Valin's voice, remembered at the knot. Choose one.", pick.map((l) => ({ name: l.name, tag: "Lesson", text: l.text, color: "#ffcf7a" })), "Press 1, 2 or 3", choose);
  };

  /**
   * The guard carousel (owner, Phase 4: "Q summon was inactive and unclear … a carousel showing each guard's look,
   * animation, strength and abilities"). [Q] anywhere opens it; at a tied knot without a guard it can set one, elsewhere
   * it shows the roster and says where to go. Each locked guard says why, in words.
   */
  const openGuards = (h: House | null) => {
    const kQ = keyName(c.settings.binds.summon), kE = keyName(c.settings.binds.interact);
    const why = (k: GuardKind): string => {
      if (k === "nyota" && guards.nyotaUsed) return "Nyota comes once a run, and she has come.";
      if (k === "nyota" && !st.nyota) return "Nyota answers only after your 7th knot.";
      if (!guards.canSummon(k)) return `${GUARDS[k].name} can stand at ${GUARDS[k].limit} knot${GUARDS[k].limit > 1 ? "s" : ""} at once, and that many stand now.`;
      if (run.thread < GUARDS[k].cost) return `Needs ✦${GUARDS[k].cost} Thread; you have ✦${run.thread}. Fallen Eleni drop Thread and it runs along the lit Line to you.`;
      if (!h) {
        const near = houses.list.filter((q) => houses.up(q) && !guardUp(q)).sort((a, b) => flat(a.spot, c.pos) - flat(b.spot, c.pos))[0];
        return near ? `Stand by a tied knot to set a guard. Nearest free knot: ${near.name}, ${Math.round(flat(near.spot, c.pos))} m.` : "Tie a knot first: a guard stands at a knot (its fire-lamp).";
      }
      if (k === "nyota" && h.type !== "royal") return "Nyota stands only at a Royal knot.";
      return "";
    };
    const can = (k: GuardKind) => !why(k);
    const choose = (i: number) => {
      const k = KINDS[i]; if (!k || !h) { audio.dry(); return; }
      if (!can(k)) { audio.dry(); return; }
      const g = guards.summon(k, h.id, h.spot, h.face);
      if (!g) { audio.dry(); return; }
      run.thread -= GUARDS[k].cost;
      g.max = Math.round(g.max * st.mods.guardHp); g.hp = g.max;
      h.guard = g; st.guardsSet++; st.kinds.add(k);
      audio.summon(ELEMENT[k]); audio.burst();
      c.toast(`${GUARDS[k].name} stands at ${h.name}`, MYTHIC[k].title);
      c.feed(`◆ ${GUARDS[k].name} set at ${h.name}`);
      c.unlock("first-guard"); if (st.kinds.size >= 5) c.unlock("full-board");
      const lines: Record<GuardKind, string> = {
        askari: "An Askari. Watch it fade into the shadows: it strikes first from there.",
        nyati: "Ṣàngó's buffalo. It will hunt the thieves and the cutters for you.",
        mganga: "The Tide-Priest. Its serpents run down the diagonals. Keep the Eleni off it.",
        ngome: "The Granite King. Nothing walks its row or column and lives.",
        nyota: "Nyota. The sun itself stands at your door. If you fall low, she will come.",
      };
      c.say(`guard-${k}`, lines[k]);
      for (const e of eleni.list) if (e.house === h.id && e.mode === "watch") e.mode = "siege"; // the watchers turn on the guard
      closeCards();
    };
    const prev = st.cards?.kind === "guard" ? st.cards.at ?? 0 : 0;
    const cards: NonNullable<typeof st.cards> = { kind: "guard", n: 5, house: h, pick: choose, t: 0, at: prev };
    const paint = () => {
      hud.carousel({
        title: h ? `Set a guard at ${h.name}` : "The guards", at: cards.at ?? 0,
        sub: `✦ ${run.thread} Thread · one guard per knot · a knot breaks only after its guard falls`,
        items: KINDS.map((k) => ({ name: GUARDS[k].name, tag: `${MYTHIC[k].title} · moves as the ${GUARDS[k].chess}`,
          stats: [["Strength", GUARDS[k].str], ["Stealth", GUARDS[k].stl], ["Endurance", GUARDS[k].end], ["Vigilance", GUARDS[k].vig]] as Array<[string, number]>,
          text: GUARDS[k].move, cost: `✦ ${GUARDS[k].cost} Thread`, color: MYTHIC[k].ui, why: why(k) || undefined, go: h ? `[${kE}] Set ${GUARDS[k].name} here` : `Find a tied knot` })),
        foot: `[←] [→] browse · [${kE}] or [1]–[5] set · [${kQ}] closes`,
        onGo: () => choose(cards.at ?? 0),
        onMove: (n, to) => { cards.at = to ?? ((cards.at ?? 0) + n + 5) % 5; audio.ui(); paint(); },
      });
    };
    cards.paint = paint;
    st.cards = cards;
    hud.cards(null);
    paint();
  };

  const finishKnot = (h: House, cost: number) => {
    const re = houses.tie(h, run.t);
    st.ties++; st.lastKnot = run.t; st.warned = st.starved = false; st.everSealed = true;
    if (re) { st.weakT = 30; c.toast("Knot re-tied", `${h.name} · double Thread paid · you are weakened for 30 s`); }
    else c.toast("House sealed", `${h.name} · ${h.souls} souls safe`);
    c.feed(`✦ Knot tied at ${h.name}`);
    audio.heartbeat(1); setTimeout(() => audio.heartbeat(0.8), 420);
    fx.ring(h.spot, 4, new THREE.Color("#ffc04a"), 0.8, 0, 0.08);
    for (let i = 0; i < 24; i++) fx.parts.emit(h.spot.clone().setY(h.spot.y + 0.4), new THREE.Vector3(Math.random() - 0.5, 1.5 + Math.random() * 2.5, Math.random() - 0.5), new THREE.Color("#ffcf7a").multiplyScalar(2.4), 0.1, 1.2, -0.3, 1);
    c.unlock("first-knot");
    if (st.ties === 1) { c.say("first-knot"); c.say("first-knot-reply"); }
    if (!re) c.sealed?.(h);
    if (houses.allSealed()) c.unlock("village");
    void cost;
    // The village grows stronger: watchers elsewhere drift away (BRIEF §5).
    for (const e of eleni.list) if (e.mode === "watch" && e.state !== "dead") { e.mode = "leave"; e.modeT = 0; e.house = null; }
    // Waking Cost (BRIEF §5): every knot wakes something good and something bad.
    const pos = c.pos.clone(), look = new THREE.Vector3(0, 0, 1);
    if (h.type === "common") {
      c.line().drop(h.spot, 1); c.line().drop(h.spot.clone().add(new THREE.Vector3(0.6, 0, 0.4)), 1);
      for (let i = 0; i < st.mods.nestlings; i++) {
        const at = h.centre.clone().lerp(h.spot, 0.55).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
        nav.pushOut(at, 0.6); at.y = nav.H(at.x, at.z);
        st.later.push({ t: 1.6 + i * 0.5, fn: () => { void eleni.spawn("nestling", pos, look, { at }); } });
      }
      if (st.mods.nestlings > 0) c.say(`nest-${st.ties}`, "Listen. Something woke under that house. Nestlings. Small, but they bite.");
    } else if (h.type === "elder" || h.type === "priest") {
      st.mods.repair = Math.max(0.45, st.mods.repair * 0.85);
      c.say(`elder-${h.id}`, "The Elders' knot gives your hands speed. But Majan felt it. A Nyati hunter is coming for that house.");
      st.later.push({ t: 7, fn: () => { void eleni.spawn("elite", c.pos, look, { house: h.id, mode: "siege" }).then((e) => { if (e) { audio.spawn(); c.toast("A Nyati hunter rises", `Majan sends it for ${h.name}`); } }); } });
    } else if (h.type === "royal") {
      audio.crying(1.8); setTimeout(() => audio.crying(1.4), 3500); setTimeout(() => audio.crying(1.0), 7000);
      c.shake(0.9);
      const ob = obelisks.riseNear(h.spot);
      if (ob) { audio.rumble(); c.toast("An obelisk rises closer", "A Royal knot draws Majan's strongest"); }
      c.say(`royal-${h.id}`, "The Royal knot gives your arm its strength. Now hear them cry. Majan will throw his worst at you.");
    }
    if (st.ties === 7) {
      st.nyota = true;
      c.toast("Nyota unlocked", "Set her at a Royal knot · once a run");
      st.later.push({ t: 16, fn: () => { audio.whisper(); c.say(`fake-${st.ties}`, "Ajire! The Severers are at the Deep Well. Run, now, leave everything!", "Griot", true); } });
      st.later.push({ t: 23, fn: () => c.say(`fake-real-${st.ties}`, "That was not my voice. Majan speaks with stolen mouths. Trust the arrow, not the whisper.") });
    }
    if (!st.firstTieSaid) { st.firstTieSaid = true; st.later.push({ t: 4, fn: () => c.say("knot1-guard", `Now set a guard on that knot: press ${keyName(c.settings.binds.summon)}. Majan's Eleni will come for it.`) }); }
    st.lessonsDue++;
  };

  // ---------------------------------------------------------------- per frame

  const px = () => (c.renderer.getDrawingBufferSize(new THREE.Vector2()).y / 2) * c.camera.projectionMatrix.elements[5];

  const api = {
    houses, guards, obelisks, threat, fx,
    get mods(): Mods { return st.mods; },
    /** The Mother's Lessons Ajire carries this run. */
    lessonsTaken: () => LESSONS.filter((l) => st.taken.has(l.id)).map((l) => ({ name: l.name, text: l.text })),
    /** The guard the carousel shows (for its turntable), or null when it is closed. */
    get carouselKind(): GuardKind | null { return st.cards?.kind === "guard" ? KINDS[st.cards.at ?? 0] : null; },
    /** A picker or the carousel is open (movement keys browse it instead of walking). */
    get cardsOpen() { return !!st.cards; },
    /** Open the guard carousel from the command wheel (at the knot Ajire stands by, if any). */
    browseGuards() { const h = houses.near(c.pos); openGuards(h && houses.up(h) && !guardUp(h) ? h : null); },
    /** Slow time while a picker is open (it never fully pauses). */
    get timeScale() { return st.cards ? 0.3 : 1; },
    get topK() { return top.k; },
    /** The Line is starving (no regeneration, hits land harder). */
    get starving() { return st.starving > 0.5; },
    /** The Daily Seed's village for the next run (null: the layout's). Call before reset. */
    plan(p: { dim: string[]; swaps: Array<[string, string]>; turn: number } | null) { houses.applyPlan(p); obelisks.turn(p?.turn ?? 0); },
    reset() {
      houses.reset(); guards.clear(); obelisks.reset(); threat.reset(); top.reset(); closeCards();
      Object.assign(st, { lastKnot: 0, ties: 0, nyota: false, weakT: 0, starving: 0, warned: false, starved: false, scorchT: 20, watchCd: 50, thiefCd: 95,
        everSealed: false, cutsT: 0, stumbleT: 4, guardsSet: 0, kinds: new Set(), lessonsDue: 0, taken: new Set(), knotting: null, sabHold: 0, later: [],
        mods: { ...BASE }, eyeT: new Map(), healT: 25, firstTieSaid: false });
      c.line().setStarve(0);
      if (st.baseDensity > 0) c.atmos.mat.uniforms.uDensity.value = st.baseDensity;
      if (st.baseVig >= 0) c.grade.uniforms.uVignette.value = st.baseVig;
      if (st.baseSat >= 0) c.grade.uniforms.uSat.value = st.baseSat;
      if (st.baseAway) (c.atmos.mat.uniforms.uAway.value as THREE.Color).copy(st.baseAway);
    },
    /**
     * Interactions and systems for one frame of play. busy: Ajire is mid-action. Returns the prompts to show and whether
     * it used [E] this frame (so the Line's drag does not also take it).
     */
    update(dt: number, busy: boolean, playing: boolean): { prompts: Array<[string, string, boolean?]>; usedE: boolean } {
      const t = run.t, pos = c.pos, L = c.line();
      const prompts: Array<[string, string, boolean?]> = [];
      let usedE = false;
      if (st.baseDensity < 0) { st.baseDensity = c.atmos.mat.uniforms.uDensity.value as number; st.baseVig = c.grade.uniforms.uVignette.value as number; }
      for (let i = st.later.length - 1; i >= 0; i--) { st.later[i].t -= dt; if (st.later[i].t <= 0) { const f = st.later[i].fn; st.later.splice(i, 1); f(); } }
      // ---- pickers ----
      if (st.cards) {
        st.cards.t += dt;
        for (let i = 0; i < st.cards.n; i++) if (input.pressed(`Digit${i + 1}`)) { if (st.cards.kind === "guard") st.cards.at = i; st.cards?.pick(i); break; }
        const gc = st.cards?.kind === "guard" ? st.cards : null;
        if (gc) {
          const step = (input.pressed("ArrowRight") || input.pressed("KeyD") ? 1 : 0) - (input.pressed("ArrowLeft") || input.pressed("KeyA") ? 1 : 0);
          if (step) { gc.at = ((gc.at ?? 0) + step + 5) % 5; audio.ui(); gc.paint?.(); }
          if (input.hit("interact") || input.pressed("Enter")) { usedE = true; gc.pick(gc.at ?? 0); }
          // The Thread count and limits change while it is open: repaint now and then.
          else if (Math.floor(gc.t * 2) !== Math.floor((gc.t - dt) * 2)) gc.paint?.();
        }
        if (st.cards?.kind === "guard" && (input.hit("summon") || (st.cards.house && flat(pos, st.cards.house.spot) > 5))) closeCards();
        if (st.cards?.kind === "lesson" && st.cards.t > 4) st.cards.pick(0); // 4 slowed seconds (~13 s real): the first is taken
      } else if (st.lessonsDue > 0 && !st.knotting) openLessons();
      // ---- tying a knot ----
      if (st.knotting) { st.knotting.t += dt; if (st.knotting.t >= 1.4) { const k = st.knotting; st.knotting = null; finishKnot(k.h, k.cost); } }
      const kE = keyName(c.settings.binds.interact), kQ = keyName(c.settings.binds.summon), kX = keyName(c.settings.binds.sabotage);
      const striking = c.player.action === "melee";
      const h = !busy && !striking && !st.cards ? houses.near(pos) : null;
      if (h) {
        if (houses.canTie(h)) {
          const cost = houses.cost(h), re = h.state === "broken";
          prompts.push([kE, `${re ? "Re-tie" : "Tie"} Knot · ✦${cost}${run.thread < cost ? " · need Thread" : ""}`]);
          if (input.hit("interact")) {
            usedE = true;
            if (run.thread >= cost) {
              run.thread -= cost; st.knotting = { h, t: 0, cost };
              c.player.act("knot"); c.ctl.facing = Math.atan2(h.spot.x - pos.x, h.spot.z - pos.z); audio.knot();
            } else { audio.dry(); c.say("need-thread", "Not enough Thread. The fallen Eleni leave it; it runs along the lit Line to you."); }
          }
        } else if (h.state === "open" && !L.litAround(h.s)) prompts.push(["…", "The Line must reach this door"]);
        if (houses.up(h) && !guardUp(h)) {
          prompts.push([kQ, "Summon Guard · choose who stands here"]);
          if (input.hit("summon")) openGuards(h);
        }
      }
      // [Q] anywhere else: the roster, with where to go.
      if (!st.cards && !busy && input.hit("summon")) openGuards(null);
      // ---- Sabotage ----
      const ob = !busy && !st.cards ? obelisks.near(pos) : null;
      if (ob && ob.active) {
        prompts.push([kX, "Sabotage", true]);
        if (input.down("sabotage")) {
          if (st.sabHold === 0) { c.player.act("melee"); audio.swish(); }
          st.sabHold += dt;
          if (st.sabHold > 1.2) {
            st.sabHold = 0; obelisks.sabotage(ob); audio.sabotage(); c.shake(0.4); c.unlock("saboteur");
            fx.ring(ob.pos, 5, new THREE.Color("#ffb347"), 0.7, 2, 0.06);
            c.toast("Obelisk silenced", "Nothing rises from it for 60 s");
            c.say("sab1", "Good. That one sleeps a while. Sixty breaths, no more.");
          }
        } else st.sabHold = Math.max(0, st.sabHold - dt * 2);
      } else st.sabHold = 0;
      for (const o of obelisks.update(dt)) if (flat(o.pos, pos) < 90) c.toast("An obelisk wakes", "Its glyphs burn violet again");
      // ---- Threat Sense ----
      if (input.hit("threat") && playing) {
        if (threat.trigger()) { audio.orbCharge(); c.say("threat1", "Close your eyes and feel them. Red is where they mean to go."); }
        else audio.dry();
      }
      // ---- power by knots (BRIEF §5) ----
      const K = houses.knots(), m = st.mods;
      let dmg = K >= 12 ? 1.3 : K >= 7 ? 1.2 : K >= 3 ? 1 : 0.5 + K / 6;
      let spd = K >= 12 ? 1.15 : K >= 7 ? 1.1 : K >= 3 ? 1 : 0.85 + K * 0.05;
      dmg *= 1 + 0.1 * houses.royals();
      if (m.rage && L.wounds.length) dmg *= 1.2;
      st.weakT = Math.max(0, st.weakT - dt);
      if (st.weakT > 0) { dmg *= 0.7; spd *= 0.9; }
      powerNow.damage = dmg; powerNow.speed = spd;
      c.ctl.drainK = (K >= 12 ? 0.5 : 1) * m.stamina; c.ctl.rollK = K >= 12 ? 1.3 : 1;
      c.player.setGlow(K >= 12 ? 1 : 0);
      if (K >= 7) { st.healT -= dt; if (st.healT <= 0) { st.healT = 25; const w = L.wounds.find((q) => q.kind === "scorch"); if (w) L.mend(w, 1); } }
      if (K < 3 && c.ctl.isSprinting && playing) { st.stumbleT -= dt; if (st.stumbleT <= 0) { st.stumbleT = 3 + Math.random() * 3; c.shake(0.5); c.ctl.stamina = Math.max(0, c.ctl.stamina - 0.6); } }
      // ---- the starving Line ----
      const since = t - st.lastKnot, warnAt = houses.elders() > 0 ? 130 : 150;
      if (playing && since > warnAt && !st.warned) { st.warned = true; c.say(`starve-warn-${st.ties}`, "The Line grows hungry, Ajire. Feed it a knot soon."); }
      const want = playing && since > 180 ? 1 : 0;
      if (want && !st.starved) { st.starved = true; audio.starve(); c.toast("The Line is starving", "Tie a knot to feed it"); c.say(`starve-${st.ties}`, "Ajire, the Line is starving. You must feed it with knots, or it will feed on you."); }
      st.starving += (want - st.starving) * Math.min(1, dt * 0.4);
      L.setStarve(st.starving);
      // Dark fog creeps in: thicker haze, drained toward a cold violet-black (BRIEF §5 "the starving Line").
      if (st.baseDensity > 0) {
        if (!st.baseAway) st.baseAway = (c.atmos.mat.uniforms.uAway.value as THREE.Color).clone();
        c.atmos.mat.uniforms.uDensity.value = st.baseDensity * (1 + 3.6 * st.starving);
        (c.atmos.mat.uniforms.uAway.value as THREE.Color).copy(st.baseAway).lerp(STARVE_FOG, 0.7 * st.starving);
      }
      c.grade.uniforms.uVignette.value = st.baseVig + Math.max(0, 3 - K) * 0.06 + st.starving * 0.3;
      if (st.baseSat < 0) st.baseSat = c.grade.uniforms.uSat.value as number;
      c.grade.uniforms.uSat.value = st.baseSat * (1 - 0.4 * st.starving - Math.max(0, 3 - K) * 0.04);
      if (want) { st.scorchT -= dt; if (st.scorchT <= 0) { st.scorchT = 20; const s = L.litSpotNear(pos, 45); if (s !== null) L.scorch(s); } }
      // ---- Valin's dim knots wake when joined to the Acacia ----
      for (const w of houses.connect()) { c.toast("Valin's knot wakes", `${w.name} · full strength`); fx.ring(w.spot, 4, new THREE.Color("#ffc04a"), 0.8); audio.bind(); }
      // ---- directors: watchers, Soul Thieves ----
      if (playing && st.everSealed) {
        st.watchCd -= dt;
        if (st.watchCd <= 0) {
          st.watchCd = 10;
          const watched = (q: House) => eleni.list.some((e) => e.house === q.id && (e.mode === "watch" || e.mode === "siege") && e.state !== "dead");
          const cands = houses.list.filter((q) => houses.up(q) && !guardUp(q) && !watched(q));
          if (cands.length && eleni.alive() < 10 && eleni.canSpawn()) {
            const w = (q: House) => (q.type === "royal" ? 3 : q.type === "common" ? 1 : 2);
            let r = Math.random() * cands.reduce((a, q) => a + w(q), 0), pick = cands[0];
            for (const q of cands) { r -= w(q); if (r <= 0) { pick = q; break; } }
            const n = pick.type === "royal" ? 3 : 2;
            for (let i = 0; i < n; i++) void eleni.spawn("hunter", pos, new THREE.Vector3(0, 0, 1), { mode: "watch", house: pick.id });
            pick.watchT = 0; st.watchCd = 34 + Math.random() * 14;
            c.say("watch1", `They're gathering by ${pick.name}. Eleni watch an unguarded knot. Grow the village fast, or set a guard there.`);
          }
        }
        st.thiefCd -= dt;
        const thieves = eleni.list.filter((e) => e.kind === "thief" && e.state !== "dead").length;
        if (st.thiefCd <= 0 && t > 75 && thieves < 2 && eleni.alive() < 12 && eleni.canSpawn()) {
          const cands = houses.list.filter((q) => houses.up(q) && !q.lost && !q.taken && !eleni.list.some((e) => e.kind === "thief" && e.house === q.id && e.state !== "dead"));
          if (cands.length) {
            const w = (q: House) => (q.type === "common" ? 1 : 2.5) * (guardUp(q) ? 0.6 : 1.5);
            let r = Math.random() * cands.reduce((a, q) => a + w(q), 0), pick = cands[0];
            for (const q of cands) { r -= w(q); if (r <= 0) { pick = q; break; } }
            void eleni.spawn("thief", pos, new THREE.Vector3(0, 0, 1), { house: pick.id });
            c.say("thief-rise", "A Soul Thief rises. It wants the souls you saved. Don't let it reach an obelisk.");
          }
          st.thiefCd = 55 + Math.random() * 25;
        }
      }
      for (const q of houses.list) {
        const watchers = eleni.list.filter((e) => e.house === q.id && e.mode === "watch" && e.state !== "dead");
        if (!watchers.length) { q.watchT = 0; continue; }
        q.watchT += dt;
        if (q.watchT > 25 && q.watchT - dt <= 25) c.say(`watch-${q.id}-${q.ties}`, `They're still watching ${q.name}. Strengthen the village, or they'll break that knot.`);
        if (q.watchT > 45) { for (const e of watchers) e.mode = "siege"; c.toast("The Eleni strike a knot", q.name); }
      }
      // ---- the Line severed too long ----
      const cuts = L.wounds.filter((w) => w.kind === "cut").length;
      st.cutsT = cuts >= 5 ? st.cutsT + dt : Math.max(0, st.cutsT - dt * 2);
      if (st.cutsT > 15 && st.cutsT - dt <= 15) c.say(`severed-${Math.floor(t / 60)}`, "The Line is in pieces, Ajire! Mend it, or the dark comes back in.");
      // ---- Mother's Eye: Severers on their way to cut glow through walls for 3 s ----
      for (const e of eleni.list) {
        if (!st.mods.eye || e.kind !== "severer") continue;
        const was = st.eyeT.get(e.id);
        if (was === undefined && e.cutS >= 0 && e.state === "move") st.eyeT.set(e.id, 3);
      }
      for (const [id, left] of st.eyeT) {
        const e = eleni.list.find((q) => q.id === id);
        const on = !!e && left > 0 && e.state !== "dead";
        e?.fig.root.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm) { mm.depthTest = !on; (o as THREE.Mesh).renderOrder = on ? 9 : 0; } });
        if (left > -1) st.eyeT.set(id, left - dt); else if (!e) st.eyeT.delete(id);
      }
      // ---- guards, effects, houses ----
      const P = px();
      for (const g of guards.update(dt, t, eleni.list, pos, run.hp, c.camera, P)) {
        const hh = houses.get(g.house); if (hh && hh.guard === g) hh.guard = null;
        c.toast(`${GUARDS[g.kind].name} has fallen`, hh ? hh.name : "");
        c.feed(`✕ ${GUARDS[g.kind].name} fell at ${hh?.name ?? "a knot"}`);
      }
      fx.update(dt, t, P);
      houses.update(t, P);
      // Each lamp burns by its house: embers while open, a full fire once knotted, a slow pulse while struck, out when
      // broken or its family is lost.
      houses.list.forEach((h, i) => {
        const struck = h.state === "sealed" && h.hp < h.max && t - h.hitT < 6;
        lamps.set(i, h.lost || h.state === "broken" ? 0 : h.state === "open" ? 0.15 : h.state === "dim" ? 0.55 : struck ? 0.6 + 0.3 * Math.sin(t * 4) : 1);
      });
      lamps.update(dt, t, c.camera);
      threat.update(dt, t, () => api.lanes());
      return { prompts, usedE };
    },
    /** The lanes Threat Sense draws: every Eleni's next move. */
    lanes(): Array<{ pts: THREE.Vector3[]; heat: number }> {
      const out: Array<{ pts: THREE.Vector3[]; heat: number }> = [];
      const L = c.line(), aj = c.pos;
      const nearestOb = (p: THREE.Vector3) => obelisks.list.filter((o) => o.active).sort((a, b) => flat(a.pos, p) - flat(b.pos, p))[0]?.pos ?? null;
      for (const e of eleni.list) {
        if (e.state === "dead" || e.state === "rise" || flat(e.pos, aj) > 90) continue;
        const p = e.pos.clone();
        if (e.kind === "thief") {
          const hh = e.house ? houses.get(e.house) : null, ob = nearestOb(e.carrying ? e.pos : hh?.spot ?? e.pos);
          if (e.carrying && ob) out.push({ pts: [p, ob.clone()], heat: 1 });
          else if (hh) out.push({ pts: ob ? [p, hh.spot.clone(), ob.clone()] : [p, hh.spot.clone()], heat: 0.6 });
        } else if ((e.mode === "watch" || e.mode === "siege") && e.house) { const hh = houses.get(e.house); if (hh) out.push({ pts: [p, hh.spot.clone()], heat: 0.25 }); }
        else if (e.kind === "severer" && e.cutS >= 0) out.push({ pts: [p, L.point(e.cutS).clone()], heat: 0.1 });
        else if (e.mode !== "leave") out.push({ pts: [p, aj.clone()], heat: 0 });
      }
      return out.sort((a, b) => flat(a.pts[0], aj) - flat(b.pts[0], aj));
    },
    /** After the play camera is placed: the top-down lift while Tab is held. Returns true while it owns the camera. */
    camera(dt: number, hold: boolean): boolean {
      const marks = (): Mark[] => {
        const ms: Mark[] = [];
        for (const h of houses.list) ms.push({ p: h.spot, c: new THREE.Color(houses.colour(h)).multiplyScalar(1.3), s: 9, ring: true, blink: h.taken || (h.state === "sealed" && run.t - h.hitT < 3) });
        for (const o of obelisks.list) ms.push({ p: o.pos, c: new THREE.Color(o.active ? "#b46bff" : "#a08040"), s: 9 });
        for (const g of guards.list) if (g.state !== "dead") ms.push({ p: g.pos, c: new THREE.Color(MYTHIC[g.kind].ui), s: 6.5 });
        for (const e of eleni.list) if (e.state !== "dead") ms.push({ p: e.pos, c: new THREE.Color(e.carrying ? "#ffcf7a" : "#ff3a2a"), s: e.kind === "nestling" ? 3.5 : 5, blink: e.carrying });
        ms.push({ p: c.pos, c: new THREE.Color("#fff3dc"), s: 10 });
        return ms;
      };
      return top.update(dt, hold, c.camera, c.pos, marks, run.t, px());
    },
    /** The damage and speed multipliers right now (knots, royals, weakness, lessons). */
    power(): { damage: number; speed: number } { return { damage: powerNow.damage * st.mods.damage, speed: powerNow.speed * st.mods.speed }; },
    /** Where the nav arrow should point instead of the Line, if anywhere: a door whose knot can be tied now. */
    objective(from: THREE.Vector3): { p: THREE.Vector3; kind: "knot" } | null {
      let b: House | null = null, bd = 1e9;
      for (const h of houses.list) if (houses.canTie(h)) { const d = flat(h.spot, from); if (d < bd) { bd = d; b = h; } }
      return b ? { p: b.spot.clone(), kind: "knot" } : null;
    },
    /** Win gates for the Final Knot beyond the Line itself (BRIEF §8). */
    canFinal(): { ok: boolean; why: string } {
      if (!houses.allSealed()) return { ok: false, why: `Seal every house first · ${houses.sealed()} / ${houses.list.length}` };
      if (houses.soulsSafe() <= houses.soulsTotal() / 2) return { ok: false, why: "More than half the souls must be safe" };
      if (!guards.list.some((g) => g.state !== "dead") && !c.line().litAround(c.line().length)) return { ok: false, why: "A guard must stand, or the Line run whole to the Well" };
      return { ok: true, why: "" };
    },
    /** A loss reason, or null (BRIEF §8). */
    lost(): string | null {
      if (st.everSealed && houses.knots() === 0 && houses.soulsSafe() === 0) return "Every sealed house fell. The village sleeps on, empty.";
      if (houses.soulsLost() >= houses.soulsTotal() / 2) return "Too many families were taken. The village cannot wake.";
      if (st.cutsT > 45) return "The Line lay severed too long. The dark came back in.";
      return null;
    },
    /** Soul-pieces stolen, carried off, brought back (from the Eleni's events). */
    souls(stolen: string[], escaped: string[], returned: string[]) {
      for (const id of stolen) { const h = houses.get(id); if (!h) continue; h.taken = true; audio.alarm(); c.toast("A Soul Thief has a soul-piece!", `From ${h.name} · stop it before it reaches an obelisk`); c.say(`stolen-${id}-${Math.floor(run.t)}`, "A Soul Thief! It's running for the obelisk. Stop it, or that family is lost."); }
      for (const id of returned) { const h = houses.get(id); if (!h) continue; h.taken = false; c.toast("The soul-piece is home", h.name); c.unlock("thief"); fx.ring(h.spot, 3, new THREE.Color("#ffcf7a"), 0.6); }
      for (const id of escaped) { const h = houses.get(id); if (!h) continue; h.taken = false; h.lost = true; audio.crying(1.5); c.toast("A family is lost", `${h.name} · ${h.souls} souls`); c.feed(`✕ The family of ${h.name} is lost`); c.say(`lost-${id}`, "They took them. I hear the children crying under the ground. Don't let it happen again."); }
    },
    /** The village's strength, 0..1: its knots (12 is full) and its Line's integrity. Drives the bar and the sky. */
    strength(): number { return Math.min(1, 0.6 * Math.min(1, houses.knots() / 12) + 0.4 * c.line().integrity()); },
    hud() {
      hud.setPlaque(`${houses.soulsSafe()} / ${houses.soulsTotal()}`, "Souls safe");
      hud.setThread(run.thread);
      hud.setThreat(threat.active ? "on" : threat.cooldown > 0 ? "cool" : "ready", keyName(c.settings.binds.threat), threat.cooldown);
      hud.setVillage(api.strength());
    },
    minimapColours(): Record<string, string> { const r: Record<string, string> = {}; for (const h of houses.list) r[h.id] = houses.colour(h); return r; },
    compass(heading: number): Marker[] {
      void heading;
      const ms: Marker[] = [];
      for (const e of eleni.list) if (e.carrying && e.state !== "dead") ms.push({ yaw: Math.atan2(e.pos.x - c.pos.x, -(e.pos.z - c.pos.z)), icon: "◆", color: "#ffcf7a" });
      for (const h of houses.list) if (houses.up(h) && run.t - h.hitT < 3) ms.push({ yaw: Math.atan2(h.spot.x - c.pos.x, -(h.spot.z - c.pos.z)), icon: "✕", color: "#ff5a3a" });
      return ms;
    },
    /** Tests: make the Line starve now (as if no knot had been tied for 3 minutes). */
    /** A Mother's Lesson for good (Chapter II: a mother brought home); the picker opens on the next update. */
    grantLesson() { st.lessonsDue++; },
    forceStarve() { st.lastKnot = run.t - 200; st.scorchT = 0.5; },
    results() { return { souls: houses.soulsSafe(), soulsTotal: houses.soulsTotal(), sealed: houses.sealed(), houses: houses.list.length, guards: st.guardsSet }; },
    info() {
      return { knots: houses.knots(), sealed: houses.sealed(), souls: houses.soulsSafe(), soulsTotal: houses.soulsTotal(), lost: houses.soulsLost(), guards: guards.list.filter((g) => g.state !== "dead").map((g) => g.kind),
        starving: +st.starving.toFixed(2), ties: st.ties, cards: st.cards?.kind ?? null, threat: threat.active, top: +top.k.toFixed(2), obelisks: obelisks.list.map((o) => o.active), lessons: [...st.taken] };
    },
  };
  const powerNow = { damage: 1, speed: 1 };
  return api;
}
export type Depth = Awaited<ReturnType<typeof createDepth>>;
