// The Eleni (BRIEF §6), Phases 1–2. At most 12 alive. Bodies are the painted mannequin family in obsidian and violet
// (src/fx/figures.ts; the owner's masquerade Eleni come with the model upgrade).
// Clips: the Universal Animation Library (CC0) on the mannequin's rig (src/game/retarget.ts).
//   Hunter    chases Ajire (or a guard who stands nearer, by its stealth) and claws at arm's length.
//   Severer   ignores Ajire, runs to a lit stretch of the Line near him and hacks it for 2.4 s: the rope is cut.
//   Whisperer keeps 15–20 m off, half behind a wall or a trunk; charges a violet orb for 2 s, then fires it. A hit costs
//             health and makes the rope flicker; a miss that lands on the Line scorches it.
//   Thief     runs to a sealed house, takes a soul-piece in 2.5 s and runs for the nearest live obelisk. Killed, the
//             piece goes home; escaped, that family is lost this run.
//   Nestling  small and quick, woken under a house by the Waking Cost.
//   Elite     Majan's Nyati hunter, sent when an Elder knot is tied: it besieges that house, then hunts Ajire.
// Modes (Phase 2): free; watch (gather round an unguarded knot and wait); siege (strike its guard, then its knot: a
// knot can only be broken after its guard falls); leave (drift away when the village grows strong, then sink).
// They rise out of the ground in violet smoke on the side of a live obelisk (Sabotage silences one for 60 s), and a
// lit, healthy Line burns any that cross it.
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { gltfLoader } from "../render/renderer";
import { createEleniFigure, type EleniFigure, type EleniKind, type GuardKind } from "../fx/figures";
import { createRetargeter } from "./retarget";
import { LOD } from "../world/lodbatch";
import type { Nav } from "./nav";
import { paintObject } from "../render/painted";
import type { LinePlay } from "./lineplay";

export type Kind = "hunter" | "severer" | "whisperer" | "thief" | "nestling" | "elite";
export type Mode = "free" | "watch" | "siege" | "leave";
const BODY: Record<Kind, GuardKind> = { hunter: "askari", severer: "nyati", whisperer: "mganga", thief: "nyota", nestling: "askari", elite: "nyati" };
const SKIN: Record<Kind, EleniKind> = { hunter: "hunter", severer: "severer", whisperer: "whisperer", thief: "thief", nestling: "nestling", elite: "severer" };
const STATS: Record<Kind, { hp: number; speed: number; r: number; dmg: number }> = {
  hunter: { hp: 100, speed: 4.6, r: 0.4, dmg: 11 }, severer: { hp: 80, speed: 5.4, r: 0.4, dmg: 8 }, whisperer: { hp: 70, speed: 3.4, r: 0.45, dmg: 18 },
  thief: { hp: 90, speed: 5.2, r: 0.4, dmg: 6 }, nestling: { hp: 35, speed: 5.9, r: 0.25, dmg: 5 }, elite: { hp: 320, speed: 5.0, r: 0.5, dmg: 20 },
};
export const NAMES: Record<Kind, string> = { hunter: "Hunter", severer: "Severer", whisperer: "Whisperer", thief: "Soul Thief", nestling: "Nestling", elite: "Nyati hunter" };

export interface Eleni {
  id: number; kind: Kind; fig: EleniFigure; pos: THREE.Vector3; yaw: number; hp: number; max: number;
  state: "rise" | "move" | "attack" | "cut" | "charge" | "steal" | "dead"; t: number; cool: number; target: THREE.Vector3 | null; cutS: number;
  actions: Map<string, THREE.AnimationAction>; cur: string; flash: number; hitT: number; orb: THREE.Object3D | null;
  mode: Mode; house: string | null; watchPt: THREE.Vector3 | null; stun: number; slowT: number; slowK: number; burnT: number;
  carrying: boolean; foe: unknown; modeT: number;
  /** Set when a kill has been credited (gun, blade, guard); the Line's burns credit the rest. */
  credited?: boolean;
}
export interface Shot { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; life: number; atGuard: unknown }

/** What the Eleni can see of the village (set by the game once guards and houses exist). */
export interface EleniWorld {
  guards(): Array<{ g: unknown; pos: THREE.Vector3; aggro: number }>;
  damageGuard(g: unknown, n: number, from: THREE.Vector3): void;
  /** A house's knot spot, and its guard if one stands. */
  knot(house: string): { pos: THREE.Vector3; guard: { g: unknown; pos: THREE.Vector3 } | null; up: boolean } | null;
  damageKnot(house: string, n: number): void;
  obelisks(): Array<{ pos: THREE.Vector3; active: boolean }>;
  burnK(): number;
}

const CLIPS = ["Zombie_Walk_Fwd_Loop", "Zombie_Idle_Loop", "Zombie_Scratch", "Sword_Regular_A", "Hit_Knockback", "Walk_Carry_Loop"];
const CLIPS1 = ["Jog_Fwd_Loop", "Sprint_Loop", "Death01", "Hit_Chest", "Spell_Simple_Enter", "Spell_Simple_Idle_Loop", "Spell_Simple_Shoot", "Walk_Loop", "Interact"];

let clipMap: Promise<Map<string, THREE.AnimationClip>> | null = null;
async function eleniClips(renderer: THREE.WebGLRenderer) {
  clipMap ??= (async () => {
    const L = gltfLoader(renderer);
    const [man, u1, u2] = await Promise.all([L.loadAsync("./assets/chars/mannequin.glb"), L.loadAsync("./assets/anim/ual1.glb"), L.loadAsync("./assets/anim/ual2.glb")]) as GLTF[];
    const r1 = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
    const r2 = createRetargeter(u2.scene, "ue", u2.animations, man.scene, "ue");
    const m = new Map<string, THREE.AnimationClip>();
    for (const n of CLIPS) { const c = r2.clip(n); if (c) m.set(n, c); }
    for (const n of CLIPS1) { const c = r1.clip(n); if (c) m.set(n, c); }
    return m;
  })();
  return clipMap;
}

export async function createEleni(renderer: THREE.WebGLRenderer, scene: THREE.Scene, nav: Nav, line: LinePlay) {
  const H = nav.H;
  const clips = await eleniClips(renderer);
  // Pre-build one of each so the first spawn does not hitch (gear models load once).
  const pool: Record<Kind, EleniFigure[]> = { hunter: [], severer: [], whisperer: [], thief: [], nestling: [], elite: [] };
  const make = async (k: Kind) => {
    const idle = k === "whisperer" ? "Spell_Simple_Idle_Loop" : "Zombie_Idle_Loop";
    const f = await createEleniFigure(renderer, clips, BODY[k], SKIN[k], idle); // one draw: gear baked in
    f.pose(idle, 0);
    if (k === "elite") f.root.scale.multiplyScalar(1.12);
    paintObject(f.root, "focal");
    return f;
  };
  // Speed pass: a body built mid-fight (gear baked into one mesh) froze play ~1 s, and the Waking Cost's own spawns
  // used up a pool of one. Pools now hold enough for a full wave (12 alive at most) before play starts.
  const PRE: Record<Kind, number> = { hunter: 4, severer: 3, whisperer: 2, thief: 2, nestling: 3, elite: 2 };
  const tPool = performance.now();
  for (const k of Object.keys(pool) as Kind[]) for (let i = 0; i < PRE[k]; i++) pool[k].push(await make(k));
  console.info(`Eleni pools built in ${Math.round(performance.now() - tPool)} ms`);

  let world: EleniWorld | null = null;
  const list: Eleni[] = [];
  const shots: Shot[] = [];
  const smoke: Array<{ s: THREE.Sprite; t: number }> = [];
  const smokeTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,.4)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  // Smoke puffs are pooled, never disposed (a disposed last puff released its program: the next one recompiled it).
  const smokeFree: THREE.Sprite[] = [];
  const puff = (p: THREE.Vector3, col: string, size: number) => {
    const s = smokeFree.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    (s.material as THREE.SpriteMaterial).color.set(col); (s.material as THREE.SpriteMaterial).opacity = 0.8;
    s.position.copy(p); s.scale.setScalar(size); scene.add(s); smoke.push({ s, t: 0 });
  };
  const orbGeo = new THREE.SphereGeometry(0.16, 14, 10);
  const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#b46bff").multiplyScalar(5) });
  let nextId = 1;

  const play = (e: Eleni, name: string, fade = 0.2, once = false, speed = 1) => {
    if (e.cur === name && !once) { const a = e.actions.get(name); if (a) a.timeScale = speed; return; }
    const clip = clips.get(name); if (!clip) return;
    let a = e.actions.get(name);
    if (!a) { a = e.fig.mixer.clipAction(clip); e.actions.set(name, a); }
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = speed;
    a.setEffectiveWeight(1); a.play();
    const prev = e.actions.get(e.cur);
    if (prev && prev !== a) prev.crossFadeTo(a, fade, false);
    e.cur = name;
  };
  const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  const liveObelisks = () => (world?.obelisks() ?? []).filter((o) => o.active);
  const nearestObelisk = (p: THREE.Vector3, any = false) => {
    let best: THREE.Vector3 | null = null, bd = 1e9;
    for (const o of any ? world?.obelisks() ?? [] : liveObelisks()) { const d = flat(o.pos, p); if (d < bd) { bd = d; best = o.pos; } }
    return best;
  };

  const api = {
    list, shots,
    link(w: EleniWorld) { world = w; },
    alive: () => list.filter((e) => e.state !== "dead").length,
    /** Can anything rise now (is any obelisk live)? */
    canSpawn: () => liveObelisks().length > 0,
    /**
     * Spawn one: 38–50 m from p (Ajire) toward a live obelisk, away from where the camera looks when possible; right
     * by the obelisk when he stands close to it. opts.at puts it exactly there (Nestlings under a house).
     */
    async spawn(kind: Kind, p: THREE.Vector3, look: THREE.Vector3, opts: { mode?: Mode; house?: string | null; at?: THREE.Vector3 } = {}) {
      let best: THREE.Vector3 | null = null;
      if (opts.at) best = opts.at.clone();
      else {
        const ob = nearestObelisk(p);
        if (!ob) return null;
        const dOb = flat(ob, p);
        let bestScore = -1e9;
        const obA = Math.atan2(ob.x - p.x, ob.z - p.z);
        for (let i = 0; i < 24; i++) {
          let x: number, z: number;
          if (dOb < 52) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 5; x = ob.x + Math.sin(a) * r; z = ob.z + Math.cos(a) * r; }
          else { const a = obA + (Math.random() - 0.5) * 2.2, r = 38 + Math.random() * 12; x = p.x + Math.sin(a) * r; z = p.z + Math.cos(a) * r; }
          if (!nav.open(x, z, 1.2)) continue;
          const v = new THREE.Vector3(x - p.x, 0, z - p.z).normalize();
          const score = -v.dot(new THREE.Vector3(look.x, 0, look.z).normalize()) + Math.random() * 0.3;
          if (score > bestScore) { bestScore = score; best = new THREE.Vector3(x, H(x, z), z); }
        }
      }
      if (!best) return null;
      const fig = pool[kind].pop() ?? await make(kind);
      fig.root.visible = true;
      const st = STATS[kind];
      const e: Eleni = { id: nextId++, kind, fig, pos: best, yaw: Math.atan2(p.x - best.x, p.z - best.z), hp: st.hp, max: st.hp, state: "rise", t: 0, cool: 1 + Math.random(),
        target: null, cutS: -1, actions: new Map(), cur: "", flash: 0, hitT: 0, orb: null,
        mode: opts.mode ?? (kind === "elite" && opts.house ? "siege" : "free"), house: opts.house ?? null, watchPt: null, stun: 0, slowT: 0, slowK: 1, burnT: 0, carrying: false, foe: null, modeT: 0 };
      fig.mixer.stopAllAction();
      play(e, kind === "whisperer" ? "Spell_Simple_Idle_Loop" : "Zombie_Idle_Loop", 0);
      scene.add(fig.root);
      list.push(e);
      puff(best.clone().setY(best.y + 0.8), "#6a2a9a", kind === "nestling" ? 1.6 : 3.2);
      return e;
    },
    /** Damage an Eleni; returns true if it died. */
    damage(e: Eleni, n: number, push?: THREE.Vector3) {
      if (e.state === "dead") return false;
      e.hp -= n; e.flash = 1;
      if (push) { e.pos.addScaledVector(push, 0.25); nav.pushOut(e.pos, STATS[e.kind].r); }
      if (e.hp <= 0) {
        e.state = "dead"; e.t = 0; play(e, "Death01", 0.12, true);
        if (e.orb) { e.orb.removeFromParent(); e.orb = null; }
        return true;
      }
      if (e.state === "move" && n >= 10 && Math.random() < 0.6) { e.hitT = 0.35; play(e, "Hit_Chest", 0.08, true, 1.6); }
      return false;
    },
    stun(e: Eleni, s: number) { if (e.state === "dead") return; e.stun = Math.max(e.stun, s); if (e.state === "charge" && e.orb) { e.orb.removeFromParent(); e.orb = null; e.state = "move"; } if (e.state === "cut" || e.state === "steal") { e.state = "move"; e.t = 0; } },
    slow(e: Eleni, k: number, s: number) { e.slowK = Math.min(e.slowK, k); e.slowT = Math.max(e.slowT, s); },
    /** Ray test against the bodies: returns the nearest hit with whether it was the head. */
    raycast(o: THREE.Vector3, d: THREE.Vector3, max: number): { e: Eleni; t: number; head: boolean; p: THREE.Vector3 } | null {
      let best: { e: Eleni; t: number; head: boolean; p: THREE.Vector3 } | null = null;
      const tmp = new THREE.Vector3();
      for (const e of list) {
        if (e.state === "dead" || e.state === "rise") continue;
        const s = e.fig.root.scale.x;
        const head = tmp.copy(e.pos).setY(e.pos.y + 1.62 * s);
        const hit = (c: THREE.Vector3, r: number) => { const oc = c.clone().sub(o); const tc = oc.dot(d); if (tc < 0 || tc > max) return -1; const d2 = oc.lengthSq() - tc * tc; return d2 < r * r ? tc - Math.sqrt(r * r - d2) : -1; };
        const th = hit(head.clone(), 0.17 * s * (e.kind === "nestling" ? 1.6 : 1));
        if (th > 0 && (!best || th < best.t)) best = { e, t: th, head: true, p: o.clone().addScaledVector(d, th) };
        for (const y of [0.35, 0.75, 1.1, 1.38]) {
          const tb = hit(new THREE.Vector3(e.pos.x, e.pos.y + y * s, e.pos.z), (y > 1.3 ? 0.25 : 0.32) * s * (e.kind === "nestling" ? 1.5 : 1));
          if (tb > 0 && (!best || tb < best.t - 0.01)) best = { e, t: tb, head: false, p: o.clone().addScaledVector(d, tb) };
        }
      }
      return best;
    },
    /**
     * Per frame. aj: Ajire's feet. Returns what the Eleni did: hits on Ajire (with direction), cuts in the Line, deaths,
     * soul-pieces stolen / escaped with / returned (by house), sparks where the Line burned them.
     */
    update(dt: number, time: number, aj: THREE.Vector3, ajVulnerable: boolean, cam?: THREE.Vector3) {
      const hits: Array<{ dmg: number; from: THREE.Vector3; kind: Kind }> = [], cuts: number[] = [], deaths: Eleni[] = [];
      const stolen: string[] = [], escaped: string[] = [], returned: string[] = [], burns: THREE.Vector3[] = [];
      let cast = false;
      const guards = world?.guards() ?? [];
      const burnK = world?.burnK() ?? 1;
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        e.t += dt; e.cool -= dt; e.hitT -= dt; e.stun -= dt; e.slowT -= dt; e.modeT += dt;
        if (e.slowT <= 0) e.slowK = 1;
        const st = STATS[e.kind];
        const toA = new THREE.Vector3(aj.x - e.pos.x, 0, aj.z - e.pos.z);
        const dA = toA.length();
        let move: THREE.Vector3 | null = null, speed = st.speed * e.slowK;
        // The Line burns crossers (BRIEF §5 addition): slow and sear while on a lit, healthy stretch.
        if (e.state !== "dead" && e.state !== "rise" && line.litNear(e.pos, 0.9)) {
          speed *= 0.5; e.burnT += dt;
          api.damage(e, 10 * burnK * dt); // a death is reported once, on its first dead frame below
          if (Math.floor(e.burnT * 6) !== Math.floor((e.burnT - dt) * 6)) burns.push(e.pos.clone().setY(e.pos.y + 0.3));
        }
        /** Claw whatever stands at arm's length in front: a guard, or Ajire. */
        const claw = (target: "ajire" | { g: unknown; pos: THREE.Vector3 }) => {
          if (target === "ajire") { if (dA < 2.3 && ajVulnerable) hits.push({ dmg: st.dmg, from: e.pos.clone(), kind: e.kind }); }
          else if (flat(target.pos, e.pos) < 2.4) world?.damageGuard(target.g, st.dmg, e.pos);
        };
        // A guard nearer than Ajire draws hunters by its stealth (aggro 0..1).
        const nearGuard = (r: number) => {
          let best: { g: unknown; pos: THREE.Vector3 } | null = null, bd = r;
          for (const g of guards) { const d = flat(g.pos, e.pos) / Math.max(0.05, g.aggro); if (d < bd) { bd = d; best = g; } }
          return best;
        };
        if (e.state === "rise") {
          const k = Math.min(1, e.t / 1.2);
          e.fig.root.position.set(e.pos.x, H(e.pos.x, e.pos.z) - 1.9 * (1 - k) * (1 - k), e.pos.z);
          if (k >= 1) { e.state = "move"; e.t = 0; }
        } else if (e.state === "dead") {
          if (e.t > 2.2) {
            e.fig.root.position.y -= dt * 1.2;
            if (e.t > 3.4) { scene.remove(e.fig.root); e.fig.root.visible = false; pool[e.kind].push(e.fig); list.splice(i, 1); }
          }
          if (e.t - dt < 1.0 && e.t >= 1.0) puff(e.pos.clone().setY(e.pos.y + 0.6), "#3a1050", 2.4);
          if (e.t - dt <= 0 || e.t === dt) { deaths.push(e); if (e.carrying && e.house) { returned.push(e.house); e.carrying = false; } }
        } else if (e.stun > 0) {
          play(e, "Hit_Knockback", 0.1, false, 0.6);
        } else if (e.mode === "leave") {
          const ob = nearestObelisk(e.pos, true);
          if (ob) move = new THREE.Vector3(ob.x - e.pos.x, 0, ob.z - e.pos.z).normalize();
          if (e.modeT > 9 && dA > 30) { scene.remove(e.fig.root); e.fig.root.visible = false; pool[e.kind].push(e.fig); list.splice(i, 1); continue; }
        } else if (e.mode === "watch" && e.house) {
          // Gather round the knot and wait (the game decides when patience runs out).
          const k = world?.knot(e.house);
          if (!k || !k.up) e.mode = "free";
          else {
            if (!e.watchPt) { const a = Math.random() * Math.PI * 2; e.watchPt = k.pos.clone().add(new THREE.Vector3(Math.sin(a) * 10, 0, Math.cos(a) * 10)); nav.pushOut(e.watchPt, 1); }
            const to = new THREE.Vector3(e.watchPt.x - e.pos.x, 0, e.watchPt.z - e.pos.z);
            if (to.length() > 1.0) { move = to.normalize(); speed *= 0.75; }
            else e.yaw = Math.atan2(k.pos.x - e.pos.x, k.pos.z - e.pos.z);
            if (dA < 6) e.mode = "free"; // Ajire walks into them: the waiting is over
          }
        } else if (e.mode === "siege" && e.house) {
          // Strike the guard first; only then the knot.
          const k = world?.knot(e.house);
          if (!k || !k.up) { e.mode = e.kind === "elite" ? "free" : "leave"; e.modeT = 0; }
          else {
            const tgt = k.guard ? k.guard.pos : k.pos;
            const to = new THREE.Vector3(tgt.x - e.pos.x, 0, tgt.z - e.pos.z), d = to.length();
            if (e.state === "attack") {
              if (e.t > 0.45 && e.t - dt <= 0.45) { if (k.guard) claw(k.guard); else if (d < 2.4) world?.damageKnot(e.house, st.dmg * 1.6); }
              if (e.t > 1.0) { e.state = "move"; e.t = 0; e.cool = 0.4; }
            } else if (d < 1.8 && e.cool <= 0) { e.state = "attack"; e.t = 0; e.yaw = Math.atan2(to.x, to.z); play(e, e.kind === "elite" ? "Sword_Regular_A" : "Zombie_Scratch", 0.1, true, 1.2); }
            else if (d > 1.4) move = to.normalize();
            if (dA < 3.5 && e.kind !== "elite") e.mode = "free";
          }
        } else if (e.kind === "hunter" || e.kind === "nestling" || e.kind === "elite") {
          const g = nearGuard(Math.min(dA, 12));
          const tPos = g ? g.pos : aj;
          const to = new THREE.Vector3(tPos.x - e.pos.x, 0, tPos.z - e.pos.z), d = to.length();
          if (e.state === "attack") {
            if (e.t > 0.45 && e.t - dt <= 0.45) claw(g ?? "ajire");
            if (e.t > 1.0) { e.state = "move"; e.t = 0; e.cool = e.kind === "nestling" ? 0.3 : 0.5; }
          } else if (d < 1.7 && e.cool <= 0) { e.state = "attack"; e.t = 0; e.yaw = Math.atan2(to.x, to.z); play(e, e.kind === "elite" ? "Sword_Regular_A" : "Zombie_Scratch", 0.1, true, e.kind === "nestling" ? 1.7 : 1.3); }
          else if (d > 1.4) { move = to.normalize(); if (d > 12) speed *= 1.15; }
        } else if (e.kind === "severer") {
          if (e.state === "cut") {
            if (e.t > 2.4) { cuts.push(e.cutS); e.state = "move"; e.t = 0; e.cutS = -1; e.cool = 6; }
            if (!line.litAt(e.cutS)) { e.state = "move"; e.t = 0; e.cutS = -1; }
          } else {
            if (e.cutS < 0 || !line.litAt(e.cutS)) { const s = e.cool <= 0 ? line.litSpotNear(aj, 30) : null; e.cutS = s ?? -1; }
            if (e.cutS >= 0) {
              const q = line.point(e.cutS), toQ = new THREE.Vector3(q.x - e.pos.x, 0, q.z - e.pos.z), dq = toQ.length();
              if (dq < 1.0) { e.state = "cut"; e.t = 0; play(e, "Sword_Regular_A", 0.15, false, 1.2); e.yaw = Math.atan2(toQ.x, toQ.z); }
              else move = toQ.normalize();
            } else if (dA < 8) move = toA.clone().normalize().negate();
            else if (dA > 22) move = toA.clone().normalize();
          }
        } else if (e.kind === "thief") {
          const k = e.house ? world?.knot(e.house) : null;
          if (e.state === "steal") {
            if (!k || !k.up) { e.state = "move"; e.t = 0; e.house = null; }
            else if (e.t > 2.5) { e.state = "move"; e.t = 0; e.carrying = true; stolen.push(e.house!); play(e, "Walk_Carry_Loop", 0.2); }
          } else if (e.carrying) {
            const ob = nearestObelisk(e.pos) ?? nearestObelisk(e.pos, true);
            if (ob) {
              const to = new THREE.Vector3(ob.x - e.pos.x, 0, ob.z - e.pos.z);
              if (to.length() < 3.2) { escaped.push(e.house!); puff(e.pos.clone().setY(e.pos.y + 1), "#6a2a9a", 3); scene.remove(e.fig.root); e.fig.root.visible = false; pool[e.kind].push(e.fig); list.splice(i, 1); continue; }
              move = to.normalize(); speed *= 1.12;
            }
          } else if (k && k.up) {
            const to = new THREE.Vector3(k.pos.x - e.pos.x, 0, k.pos.z - e.pos.z);
            if (to.length() < 1.6) { e.state = "steal"; e.t = 0; e.yaw = Math.atan2(to.x, to.z); play(e, "Interact", 0.15, false, 0.8); }
            else move = to.normalize();
          } else if (dA > 2) move = toA.clone().normalize(); // nothing left to steal: it turns on him
        } else if (e.kind === "whisperer") {
          if (e.state === "charge") {
            const g = e.foe as { g: unknown; pos: THREE.Vector3 } | null;
            const tp = g ? g.pos : aj;
            e.yaw = Math.atan2(tp.x - e.pos.x, tp.z - e.pos.z);
            if (e.orb) e.orb.scale.setScalar(0.3 + Math.min(1, e.t / 2) * 1.2);
            if (e.t >= 2.0) {
              const from = e.pos.clone().setY(e.pos.y + 1.45);
              const to = tp.clone().setY(tp.y + 1.1);
              const v = to.sub(from).normalize().multiplyScalar(17);
              const m = new THREE.Mesh(orbGeo, orbMat); m.position.copy(from); scene.add(m);
              shots.push({ mesh: m, pos: from, vel: v, life: 3, atGuard: g?.g ?? null });
              if (e.orb) { e.orb.removeFromParent(); e.orb = null; }
              play(e, "Spell_Simple_Shoot", 0.1, true);
              e.state = "move"; e.t = 0; e.cool = 4 + Math.random() * 2.5;
            }
          } else {
            // Hold 15–20 m away, preferring a spot half behind a wall (peeking past it).
            if (!e.target || e.t > 6) {
              e.t = 0;
              let best: THREE.Vector3 | null = null, bs = -1e9;
              for (let k2 = 0; k2 < 16; k2++) {
                const a = Math.random() * Math.PI * 2, r = 15 + Math.random() * 5;
                const x = aj.x + Math.sin(a) * r, z = aj.z + Math.cos(a) * r;
                if (!nav.open(x, z, 0.8)) continue;
                const near = nav.near(x, z, 2.5).length > 0;
                const sc = (near ? 2 : 0) - Math.hypot(x - e.pos.x, z - e.pos.z) * 0.05 + Math.random() * 0.5;
                if (sc > bs) { bs = sc; best = new THREE.Vector3(x, 0, z); }
              }
              e.target = best;
            }
            if (e.target) {
              const toT = new THREE.Vector3(e.target.x - e.pos.x, 0, e.target.z - e.pos.z);
              if (toT.length() > 1.2) move = toT.normalize();
            }
            if (e.cool <= 0 && dA < 26 && dA > 6) {
              const g = nearGuard(dA * 0.8);
              e.foe = g && Math.random() < 0.35 ? g : null;
              e.state = "charge"; e.t = 0; cast = true; play(e, "Spell_Simple_Enter", 0.2, true);
              const orb = new THREE.Mesh(orbGeo, orbMat); orb.scale.setScalar(0.3);
              e.fig.bones.hand_r?.add(orb); orb.position.set(0, 0.12, 0); e.orb = orb;
            }
          }
        }
        // Walk.
        if (move && e.hitT <= 0 && e.stun <= 0 && e.state === "move") {
          for (const o of list) if (o !== e && o.state !== "dead") { const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < 1.2 && d > 1e-3) move.add(new THREE.Vector3(dx / d, 0, dz / d).multiplyScalar(0.8)); }
          move.normalize();
          e.pos.addScaledVector(move, speed * dt);
          nav.pushOut(e.pos, st.r);
          let dy = Math.atan2(move.x, move.z) - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          e.yaw += dy * Math.min(1, dt * 8);
          if (e.kind === "whisperer") play(e, "Walk_Loop", 0.25, false, 1.1);
          else if (e.kind === "severer" || e.kind === "nestling") play(e, "Sprint_Loop", 0.25, false, e.kind === "nestling" ? 1.3 : 0.85);
          else if (e.kind === "thief") play(e, e.carrying ? "Walk_Carry_Loop" : "Jog_Fwd_Loop", 0.25, false, e.carrying ? 1.6 : 1.1);
          else play(e, speed > 4 ? "Jog_Fwd_Loop" : "Zombie_Walk_Fwd_Loop", 0.25, false, 1.1);
        } else if (e.state === "move" && e.hitT <= 0 && e.stun <= 0) {
          if ((e.kind === "hunter" || e.kind === "elite") && dA < 3) e.yaw = Math.atan2(toA.x, toA.z);
          play(e, e.kind === "whisperer" ? "Spell_Simple_Idle_Loop" : "Zombie_Idle_Loop", 0.3);
        }
        if (e.state !== "rise") { e.pos.y = H(e.pos.x, e.pos.z); if (e.state !== "dead" || e.t < 2.2) e.fig.root.position.copy(e.pos); }
        e.fig.root.rotation.y = e.yaw;
        // Hit flash: violet glow on the cracks; burning on the Line glows gold.
        e.flash = Math.max(0, e.flash - dt * 6);
        const burning = e.burnT > 0 && line.litNear(e.pos, 0.9);
        e.fig.mat.emissive.setRGB(0.5 * e.flash + (burning ? 0.6 : 0), 0.2 * e.flash + (burning ? 0.35 : 0), 0.9 * e.flash);
        e.fig.update(dt, time);
        // Detail level by distance from the camera (Ajire's when none is given): 6k near, 3k, then 1.5k.
        const dc = cam ? cam.distanceTo(e.pos) : flat(e.pos, aj) + 4;
        e.fig.setLod(dc < 12 * LOD.scale ? 0 : dc < 30 * LOD.scale ? 1 : 2);
      }
      // Orbs in flight.
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.pos.addScaledVector(s.vel, dt); s.mesh.position.copy(s.pos); s.life -= dt;
        const chest = aj.clone().setY(aj.y + 1.1);
        let gone = false;
        const gHit = s.atGuard ? guards.find((g) => g.g === s.atGuard && s.pos.distanceTo(g.pos.clone().setY(g.pos.y + 1.1)) < 0.8) : null;
        if (gHit) { world?.damageGuard(gHit.g, 18, s.pos.clone().sub(s.vel)); gone = true; }
        else if (s.pos.distanceTo(chest) < 0.65) { if (ajVulnerable) hits.push({ dmg: 18, from: s.pos.clone().sub(s.vel), kind: "whisperer" }); gone = true; }
        else if (s.pos.y < H(s.pos.x, s.pos.z) + 0.1 || s.life <= 0) {
          const rs = line.nearestOnRope(s.pos, 1.4);
          if (rs !== null && s.pos.y < H(s.pos.x, s.pos.z) + 0.4) line.scorch(rs);
          gone = true;
        }
        if (gone) { puff(s.pos.clone(), "#9a4aff", 1.4); scene.remove(s.mesh); shots.splice(i, 1); }
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const p = smoke[i]; p.t += dt;
        p.s.position.y += dt * 0.8; p.s.scale.multiplyScalar(1 + dt * 0.8);
        (p.s.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.8 - p.t * 0.9);
        if (p.t > 0.9) { scene.remove(p.s); smokeFree.push(p.s); smoke.splice(i, 1); }
      }
      return { hits, cuts, deaths, cast, stolen, escaped, returned, burns };
    },
    /** Boot warm-up: one pooled body of each kind, an orb and a smoke puff (added to the scene only while compiling). */
    warmSet(): THREE.Object3D[] {
      const out: THREE.Object3D[] = (Object.keys(pool) as Kind[]).map((k) => pool[k][0]?.root).filter((r) => !!r) as THREE.Object3D[];
      out.push(new THREE.Mesh(orbGeo, orbMat));
      if (!smokeFree.length) smokeFree.push(new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.8 })));
      out.push(smokeFree[0]);
      return out;
    },
    clear() {
      for (const e of list) { scene.remove(e.fig.root); if (e.orb) e.orb.removeFromParent(); pool[e.kind].push(e.fig); }
      list.length = 0;
      for (const s of shots) scene.remove(s.mesh);
      shots.length = 0;
    },
  };
  return api;
}
export type EleniSystem = Awaited<ReturnType<typeof createEleni>>;
