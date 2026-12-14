// The Eleni in Phase 1 (BRIEF §6): Hunters, Severers and Whisperers, at most 12 alive. Bodies are the painted
// mannequin family in obsidian and violet (src/fx/figures.ts; the owner's masquerade Eleni come with the model upgrade).
// Clips: the Universal Animation Library (CC0) on the mannequin's rig (src/game/retarget.ts).
//   Hunter    chases Ajire and claws him at arm's length.
//   Severer   ignores Ajire, runs to a lit stretch of the Line near him and hacks it for 2.4 s: the rope is cut.
//   Whisperer keeps 15–20 m off, half behind a wall or a trunk; charges a violet orb for 2 s, then fires it. A hit costs
//             health and makes the rope flicker; a miss that lands on the Line scorches it.
// They rise out of the ground in violet smoke, 38–50 m from Ajire, on the side of the nearest obelisk.
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import layout from "../world/layout.json";
import { gltfLoader } from "../render/renderer";
import { createFigure, obelisk, type Figure, type EleniKind, type GuardKind } from "../fx/figures";
import { createRetargeter } from "./retarget";
import type { Collider } from "../world/village";
import type { LinePlay } from "./lineplay";

export type Kind = "hunter" | "severer" | "whisperer";
const BODY: Record<Kind, GuardKind> = { hunter: "askari", severer: "nyati", whisperer: "mganga" };
const STATS: Record<Kind, { hp: number; speed: number; r: number }> = {
  hunter: { hp: 100, speed: 4.6, r: 0.4 }, severer: { hp: 80, speed: 5.4, r: 0.4 }, whisperer: { hp: 70, speed: 3.4, r: 0.45 },
};

export interface Eleni {
  id: number; kind: Kind; fig: Figure; pos: THREE.Vector3; yaw: number; hp: number; max: number;
  state: "rise" | "move" | "attack" | "cut" | "charge" | "dead"; t: number; cool: number; target: THREE.Vector3 | null; cutS: number;
  actions: Map<string, THREE.AnimationAction>; cur: string; flash: number; hitT: number; orb: THREE.Object3D | null;
}
export interface Shot { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; life: number }

const CLIPS = ["Zombie_Walk_Fwd_Loop", "Zombie_Idle_Loop", "Zombie_Scratch", "Sword_Regular_A", "Hit_Knockback"];
const CLIPS1 = ["Jog_Fwd_Loop", "Sprint_Loop", "Death01", "Hit_Chest", "Spell_Simple_Enter", "Spell_Simple_Idle_Loop", "Spell_Simple_Shoot", "Walk_Loop"];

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

export async function createEleni(renderer: THREE.WebGLRenderer, scene: THREE.Scene, H: (x: number, z: number) => number, colliders: Collider[], line: LinePlay) {
  const clips = await eleniClips(renderer);
  // Pre-build one of each so the first spawn does not hitch (gear models load once).
  const pool: Record<Kind, Figure[]> = { hunter: [], severer: [], whisperer: [] };
  const make = async (k: Kind) => {
    const f = await createFigure(renderer, clips, BODY[k], true, k as EleniKind);
    f.pose(k === "whisperer" ? "Spell_Simple_Idle_Loop" : "Zombie_Idle_Loop", 0);
    f.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = false; });
    return f;
  };
  for (const k of ["hunter", "severer", "whisperer"] as Kind[]) pool[k].push(await make(k));

  // Obelisks on the rim (the Eleni's source; Sabotage comes in Phase 2). No point lights (one sun only).
  for (const [x, z] of layout.obelisks) {
    const o = obelisk();
    o.children.filter((c) => (c as THREE.PointLight).isLight).forEach((c) => o.remove(c));
    o.position.set(x, H(x, z), z);
    scene.add(o);
  }

  // Colliders by 16 m cell.
  const grid = new Map<string, Collider[]>();
  const cell = (x: number, z: number) => `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
  for (const c of colliders) {
    for (let gx = Math.floor((c.x - c.r) / 16); gx <= Math.floor((c.x + c.r) / 16); gx++)
      for (let gz = Math.floor((c.z - c.r) / 16); gz <= Math.floor((c.z + c.r) / 16); gz++) {
        const k = `${gx},${gz}`; if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(c);
      }
  }
  const pushOut = (p: THREE.Vector3, r: number) => {
    for (const c of grid.get(cell(p.x, p.z)) ?? []) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m && d > 1e-5) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; }
    }
  };
  const blocked = (x: number, z: number, r: number) => (grid.get(cell(x, z)) ?? []).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + r);
  const inRiver = (x: number, z: number) => { const R = layout.river; return Math.abs(x - (R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander)) < R.width / 2 + 3; };

  const list: Eleni[] = [];
  const shots: Shot[] = [];
  const smoke: Array<{ s: THREE.Sprite; t: number }> = [];
  const smokeTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,.4)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const puff = (p: THREE.Vector3, col: string, size: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: col, transparent: true, depthWrite: false, opacity: 0.8 }));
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

  const api = {
    list, shots,
    alive: () => list.filter((e) => e.state !== "dead").length,
    /** Spawn one near p (Ajire), away from where the camera looks when possible. */
    async spawn(kind: Kind, p: THREE.Vector3, look: THREE.Vector3) {
      let best: THREE.Vector3 | null = null, bestScore = -1e9;
      // Lean toward the nearest obelisk.
      let ob = layout.obelisks[0], obd = 1e9;
      for (const o of layout.obelisks) { const d = Math.hypot(o[0] - p.x, o[1] - p.z); if (d < obd) { obd = d; ob = o; } }
      const obA = Math.atan2(ob[0] - p.x, ob[1] - p.z);
      for (let i = 0; i < 24; i++) {
        const a = obA + (Math.random() - 0.5) * 2.6, r = 38 + Math.random() * 12;
        const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (Math.hypot(x, z) > 205 || inRiver(x, z) || blocked(x, z, 1.2)) continue;
        const v = new THREE.Vector3(x - p.x, 0, z - p.z).normalize();
        const score = -v.dot(new THREE.Vector3(look.x, 0, look.z).normalize()) + Math.random() * 0.3;
        if (score > bestScore) { bestScore = score; best = new THREE.Vector3(x, H(x, z), z); }
      }
      if (!best) return null;
      const fig = pool[kind].pop() ?? await make(kind);
      fig.root.visible = true;
      const st = STATS[kind];
      const e: Eleni = { id: nextId++, kind, fig, pos: best, yaw: Math.atan2(p.x - best.x, p.z - best.z), hp: st.hp, max: st.hp, state: "rise", t: 0, cool: 1 + Math.random(),
        target: null, cutS: -1, actions: new Map(), cur: "", flash: 0, hitT: 0, orb: null };
      fig.mixer.stopAllAction();
      play(e, kind === "whisperer" ? "Spell_Simple_Idle_Loop" : "Zombie_Idle_Loop", 0);
      scene.add(fig.root);
      list.push(e);
      puff(best.clone().setY(best.y + 0.8), "#6a2a9a", 3.2);
      return e;
    },
    /** Damage an Eleni; returns true if it died. */
    damage(e: Eleni, n: number, push?: THREE.Vector3) {
      if (e.state === "dead") return false;
      e.hp -= n; e.flash = 1;
      if (push) e.pos.addScaledVector(push, 0.25);
      if (e.hp <= 0) {
        e.state = "dead"; e.t = 0; play(e, "Death01", 0.12, true);
        if (e.orb) { e.orb.removeFromParent(); e.orb = null; }
        return true;
      }
      if (e.state === "move" && Math.random() < 0.6) { e.hitT = 0.35; play(e, "Hit_Chest", 0.08, true, 1.6); }
      return false;
    },
    /** Ray test against the bodies: returns the nearest hit with whether it was the head. */
    raycast(o: THREE.Vector3, d: THREE.Vector3, max: number): { e: Eleni; t: number; head: boolean; p: THREE.Vector3 } | null {
      let best: { e: Eleni; t: number; head: boolean; p: THREE.Vector3 } | null = null;
      const tmp = new THREE.Vector3();
      for (const e of list) {
        if (e.state === "dead" || e.state === "rise") continue;
        const s = e.fig.root.scale.x;
        // Head: a sphere; body: a vertical capsule sampled as spheres.
        const head = tmp.copy(e.pos).setY(e.pos.y + 1.62 * s);
        const hit = (c: THREE.Vector3, r: number) => { const oc = c.clone().sub(o); const tc = oc.dot(d); if (tc < 0 || tc > max) return -1; const d2 = oc.lengthSq() - tc * tc; return d2 < r * r ? tc - Math.sqrt(r * r - d2) : -1; };
        const th = hit(head.clone(), 0.17 * s);
        if (th > 0 && (!best || th < best.t)) best = { e, t: th, head: true, p: o.clone().addScaledVector(d, th) };
        for (const y of [0.35, 0.75, 1.1, 1.38]) {
          const tb = hit(new THREE.Vector3(e.pos.x, e.pos.y + y * s, e.pos.z), (y > 1.3 ? 0.25 : 0.32) * s);
          if (tb > 0 && (!best || tb < best.t - 0.01)) best = { e, t: tb, head: false, p: o.clone().addScaledVector(d, tb) };
        }
      }
      return best;
    },
    /**
     * Per frame. aj: Ajire's feet; returns what the Eleni did to him (damage hits with their direction) and to the
     * Line (cuts).
     */
    update(dt: number, time: number, aj: THREE.Vector3, ajVulnerable: boolean): { hits: Array<{ dmg: number; from: THREE.Vector3; kind: Kind }>; cuts: number[]; deaths: Eleni[]; cast: boolean } {
      const hits: Array<{ dmg: number; from: THREE.Vector3; kind: Kind }> = [], cuts: number[] = [], deaths: Eleni[] = [];
      let cast = false;
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        e.t += dt; e.cool -= dt; e.hitT -= dt;
        const st = STATS[e.kind];
        const toA = new THREE.Vector3(aj.x - e.pos.x, 0, aj.z - e.pos.z);
        const dA = toA.length();
        let move: THREE.Vector3 | null = null, speed = st.speed;
        if (e.state === "rise") {
          const k = Math.min(1, e.t / 1.2);
          e.fig.root.position.set(e.pos.x, H(e.pos.x, e.pos.z) - 1.9 * (1 - k) * (1 - k), e.pos.z);
          if (k >= 1) { e.state = "move"; e.t = 0; }
        } else if (e.state === "dead") {
          if (e.t > 2.2) {
            e.fig.root.position.y -= dt * 1.2;
            if (e.t > 3.4) { scene.remove(e.fig.root); e.fig.root.visible = false; pool[e.kind].push(e.fig); list.splice(i, 1); }
          }
          if (e.t - dt < 1.0 && e.t >= 1.0) { puff(e.pos.clone().setY(e.pos.y + 0.6), "#3a1050", 2.4); deaths.push(e); }
        } else if (e.kind === "hunter") {
          if (e.state === "attack") {
            if (e.t > 0.45 && e.t - dt <= 0.45 && dA < 2.3 && ajVulnerable) hits.push({ dmg: 11, from: e.pos.clone(), kind: e.kind });
            if (e.t > 1.0) { e.state = "move"; e.t = 0; e.cool = 0.5; }
          } else if (dA < 1.7 && e.cool <= 0) { e.state = "attack"; e.t = 0; play(e, "Zombie_Scratch", 0.1, true, 1.3); }
          else if (dA > 1.4) { move = toA.normalize(); if (dA > 12) speed *= 1.15; }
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
            } else if (dA < 8) move = toA.normalize().negate(); // nothing to cut: keep away from him
            else if (dA > 22) move = toA.normalize();
          }
        } else if (e.kind === "whisperer") {
          if (e.state === "charge") {
            e.yaw = Math.atan2(toA.x, toA.z);
            if (e.orb) e.orb.scale.setScalar(0.3 + Math.min(1, e.t / 2) * 1.2);
            if (e.t >= 2.0) {
              // Fire at his chest, leading him a little.
              const from = e.pos.clone().setY(e.pos.y + 1.45);
              const to = aj.clone().setY(aj.y + 1.1);
              const v = to.sub(from).normalize().multiplyScalar(17);
              const m = new THREE.Mesh(orbGeo, orbMat); m.position.copy(from); scene.add(m);
              shots.push({ mesh: m, pos: from, vel: v, life: 3 });
              if (e.orb) { e.orb.removeFromParent(); e.orb = null; }
              play(e, "Spell_Simple_Shoot", 0.1, true);
              e.state = "move"; e.t = 0; e.cool = 4 + Math.random() * 2.5;
            }
          } else {
            // Hold 15–20 m away, preferring a spot half behind a wall (peeking past it).
            if (!e.target || e.t > 6) {
              e.t = 0;
              let best: THREE.Vector3 | null = null, bs = -1e9;
              for (let k = 0; k < 16; k++) {
                const a = Math.random() * Math.PI * 2, r = 15 + Math.random() * 5;
                const x = aj.x + Math.sin(a) * r, z = aj.z + Math.cos(a) * r;
                if (blocked(x, z, 0.8) || inRiver(x, z) || Math.hypot(x, z) > 205) continue;
                const near = (grid.get(cell(x, z)) ?? []).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 2.5);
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
              e.state = "charge"; e.t = 0; cast = true; play(e, "Spell_Simple_Enter", 0.2, true);
              const orb = new THREE.Mesh(orbGeo, orbMat); orb.scale.setScalar(0.3);
              e.fig.bones.hand_r?.add(orb); orb.position.set(0, 0.12, 0); e.orb = orb;
            }
          }
        }
        // Walk.
        if (move && e.hitT <= 0 && e.state === "move") {
          // Keep apart from each other.
          for (const o of list) if (o !== e && o.state !== "dead") { const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < 1.2 && d > 1e-3) move.add(new THREE.Vector3(dx / d, 0, dz / d).multiplyScalar(0.8)); }
          move.normalize();
          e.pos.addScaledVector(move, speed * dt);
          pushOut(e.pos, st.r);
          let dy = Math.atan2(move.x, move.z) - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          e.yaw += dy * Math.min(1, dt * 8);
          if (e.kind === "whisperer") play(e, "Walk_Loop", 0.25, false, 1.1);
          else if (e.kind === "severer") play(e, "Sprint_Loop", 0.25, false, 0.85);
          else play(e, speed > 4 ? "Jog_Fwd_Loop" : "Zombie_Walk_Fwd_Loop", 0.25, false, 1.1);
        } else if (e.state === "move" && e.hitT <= 0) {
          if (e.kind === "hunter" && dA < 3) e.yaw = Math.atan2(toA.x, toA.z);
          play(e, e.kind === "whisperer" ? "Spell_Simple_Idle_Loop" : "Zombie_Idle_Loop", 0.3);
        }
        if (e.state !== "rise") { e.pos.y = H(e.pos.x, e.pos.z); if (e.state !== "dead" || e.t < 2.2) e.fig.root.position.copy(e.pos); }
        e.fig.root.rotation.y = e.yaw;
        // Hit flash: violet glow on the cracks.
        e.flash = Math.max(0, e.flash - dt * 6);
        const u = e.fig.mat.userData.u as Record<string, THREE.IUniform>;
        e.fig.mat.emissive.setRGB(0.5 * e.flash, 0.2 * e.flash, 0.9 * e.flash);
        void u;
        e.fig.update(dt, time);
      }
      // Orbs in flight.
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.pos.addScaledVector(s.vel, dt); s.mesh.position.copy(s.pos); s.life -= dt;
        const chest = aj.clone().setY(aj.y + 1.1);
        let gone = false;
        if (s.pos.distanceTo(chest) < 0.65) { if (ajVulnerable) hits.push({ dmg: 18, from: s.pos.clone().sub(s.vel), kind: "whisperer" }); gone = true; }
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
        if (p.t > 0.9) { scene.remove(p.s); (p.s.material as THREE.SpriteMaterial).dispose(); smoke.splice(i, 1); }
      }
      return { hits, cuts, deaths, cast };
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
