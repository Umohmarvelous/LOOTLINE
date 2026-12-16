// The Line in play (BRIEF §4, Phase 1): Valin's rope runs door to door along layout.linePath, from Ajire's hut through
// the Acacia and every house to the Deep Well. The attack knocked one stretch of every leg off its path: it lies tangled
// beside a faint gold scar, and the rest of that leg lies dim. [Hold E] near it: Ajire binds it with Valin's dagger (only
// a Keeper's blade binds the Line), the stretch slides back onto the scar and the glyphs relight from his hand along
// the whole leg. Severers cut it; Whisperers' orbs scorch it; [R] mends a cut (he kneels and knots it, the gap closes
// from both ends). Thread from fallen Eleni slides along a lit rope to his feet.
// One rope mesh for the whole Line: a 4096-texel state strip says where it is shown, how healthy and where it glows
// (src/fx/line.ts), so binding and cutting change texels, not geometry. Each shifted stretch is its own small mesh.
import * as THREE from "three";
import { loadSettings } from "./settings";
import layout from "../world/layout.json";
import type { Door, Collider } from "../world/village";
import { createLine, createScars, drape, shiftedPath, smoothPath, type Line } from "../fx/line";
import { starRoute, legShown } from "./route";

export interface Stretch { leg: number; s0: number; s1: number; mesh: Line; scar: number; trueXZ: Array<[number, number]>; shifted: THREE.Vector3[]; truePts: THREE.Vector3[]; state: "shifted" | "binding" | "bound"; t: number }
export interface Wound { s: number; kind: "cut" | "scorch"; gap: number; mend: number }
export interface Orb { mesh: THREE.Mesh; mode: "hop" | "slide" | "fly" | "wait"; s: number; t: number; from: THREE.Vector3; to: THREE.Vector3; value: number }

const DIM = 0.12;      // health of a leg whose stretch is still shifted
const STRETCH = 14;    // metres knocked off each leg

export function createLinePlay(scene: THREE.Scene, H: (x: number, z: number) => number, doors: Door[], colliders: Collider[]) {
  // ---- the route (src/game/route.ts): one rope per house, from the lamp-pole beside its door to the great tree,
  // tied round the trunk; then the tree to the Deep Well. Walked as one path; a house's way back is never drawn. ----
  const route = starRoute();
  const tree = colliders.filter((c) => Math.hypot(c.x - layout.acacia[0], c.z - layout.acacia[1]) < 4).sort((a, b) => b.r - a.r)[0];
  const trunkR = Math.min(2.2, tree?.r ?? 1.2);
  const TX = layout.acacia[0], TZ = layout.acacia[1];
  const nodeXZ = (id: string, prev: [number, number] | null): [number, number] => {
    if (id === "acacia") {
      const [px, pz] = prev ?? [10, 10]; const d = Math.hypot(px - TX, pz - TZ) || 1;
      return [TX + ((px - TX) / d) * (trunkR + 0.12), TZ + ((pz - TZ) / d) * (trunkR + 0.12)];
    }
    if (id === "well") { const [wx, wz] = layout.deepWell; return [wx + 3, wz + 2]; }
    // The lamp-pole stands beside the door, not in front of it (owner, 16 Dec): out 1.3 m and 1.7 m to the door's right.
    const b = layout.buildings.find((q) => q.id === id)!;
    let best: Door | null = null, bd = 1e9;
    for (const d of doors) { const k = Math.hypot(d.pos.x - b.pos[0], d.pos.z - b.pos[1]); if (k < bd) { bd = k; best = d; } }
    if (best && bd < b.size * 1.2) return [best.pos.x + best.normal.x * 1.3 + best.normal.z * 1.7, best.pos.z + best.normal.z * 1.3 - best.normal.x * 1.7];
    return [b.pos[0], b.pos[1] + b.size * 0.7];
  };
  const nodes: Array<[number, number]> = [];
  for (const id of route) nodes.push(nodeXZ(id, id === "acacia" ? nodes[nodes.length - 1] ?? null : null));
  // Each leg on its own: control points pushed out of any collider (walls, trunks; not the great tree's own ring),
  // smoothed and draped; joined end to end so every node sits exactly on a known point of the path.
  const pts: THREE.Vector3[] = [], nodePt: number[] = [0];
  for (let i = 0; i < nodes.length - 1; i++) {
    const [x0, z0] = nodes[i], [x1, z1] = nodes[i + 1];
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6));
    const ctrl: Array<[number, number]> = [];
    for (let k = 0; k <= n; k++) {
      let x = x0 + (x1 - x0) * (k / n), z = z0 + (z1 - z0) * (k / n);
      if (k > 0 && k < n) for (let it = 0; it < 3; it++) for (const c of colliders) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + 1.2;
        if (d < m && d > 1e-4 && c.r < 14) { x = c.x + (dx / d) * m; z = c.z + (dz / d) * m; }
      }
      ctrl.push([x, z]);
    }
    const leg = drape(smoothPath(ctrl, 0.5), H, 0.5, 0);
    for (let k = i === 0 ? 0 : 1; k < leg.length; k++) pts.push(leg[k]);
    nodePt.push(pts.length - 1);
  }
  // Tied, not just lying there: the rope climbs the last metres to the trunk (tied at ~1 m) and to the lamp-pole.
  const lamps = route.map((id, i) => (id !== "acacia" && id !== "well" ? nodes[i] : null)).filter((q): q is [number, number] => !!q);
  for (const q of pts) {
    const dT = Math.hypot(q.x - TX, q.z - TZ);
    let lift = 1.0 * THREE.MathUtils.smoothstep(trunkR + 2.8 - dT, 0, 2.6);
    for (const [lx, lz] of lamps) { const d = Math.hypot(q.x - lx, q.z - lz); if (d < 1.9) lift = Math.max(lift, 0.8 * THREE.MathUtils.smoothstep(1.9 - d, 0, 1.6)); }
    q.y += lift;
  }
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const cumL = cum[cum.length - 1];
  const legU = nodePt.map((i) => cum[i] / cumL);
  const hiddenU: Array<[number, number]> = [];
  for (let i = 0; i < nodes.length - 1; i++) if (!legShown(route, i)) hiddenU.push([legU[i], legU[i + 1]]);
  // 1.6 rings per metre (was 2.2); Low: 0.9 and four sides (read at start; a tier change takes effect on the next load).
  const low = loadSettings().quality === "low";
  // The spokes run straight: 0.8 rings a metre (0.5 on Low) keeps the Line under 40k triangles.
  const rope = createLine(pts, { perMetre: low ? 0.4 : 0.8, radial: low ? 4 : 6, texels: 4096, hide: hiddenU });
  scene.add(rope.mesh);
  const L = rope.length, N = rope.texels, D = rope.data;
  const k3 = L / cumL;
  const legS = legU.map((u) => u * L);
  legS[0] = 0; legS[legS.length - 1] = L;
  const legOf = (s: number) => { for (let i = 0; i < legS.length - 1; i++) if (s < legS[i + 1]) return i; return legS.length - 2; };
  const P = (s: number, out = new THREE.Vector3()) => rope.curve.getPointAt(THREE.MathUtils.clamp(s / L, 0, 1), out);
  // The ties: every rope coils twice round the trunk where it is tied, and round its lamp-pole; all the coils are one
  // rope mesh (one draw), the jumps between them left undrawn.
  const coilPts: THREE.Vector3[] = [], coilHide: number[] = [];
  const helix = (cx: number, cz: number, r: number, a0: number, turns: number, y0: number, y1: number) => {
    const g = H(cx, cz), n = Math.ceil(turns * 20);
    if (coilPts.length) coilHide.push(coilPts.length - 1);
    for (let k = 0; k <= n; k++) { const t = k / n, a = a0 + t * turns * Math.PI * 2; coilPts.push(new THREE.Vector3(cx + Math.cos(a) * r, g + y0 + (y1 - y0) * t, cz + Math.sin(a) * r)); }
  };
  for (let i = 0; i < nodes.length - 1; i++) {
    if (!legShown(route, i)) continue;
    const [ax, az] = route[i] === "acacia" ? nodes[i] : nodes[i + 1];
    helix(TX, TZ, trunkR + 0.06, Math.atan2(az - TZ, ax - TX), 1.15, 0.8 + (i % 4) * 0.09, 0.95 + (i % 4) * 0.09);
    const hut = route[i] === "acacia" ? i + 1 : route[i] !== "acacia" && route[i] !== "well" ? i : -1;
    if (hut >= 0 && route[hut] !== "well") { const [lx, lz] = nodes[hut]; helix(lx, lz, 0.12, 0, 2.2, 0.72, 0.92); }
  }
  let ties: Line | null = null;
  if (coilPts.length > 2 && !low) { // Low: no coil mesh (the ropes still climb to the trunk); its triangle cap is half
    const cc: number[] = [0];
    for (let i = 1; i < coilPts.length; i++) cc.push(cc[i - 1] + coilPts[i].distanceTo(coilPts[i - 1]));
    const tl = cc[cc.length - 1];
    ties = createLine(coilPts, { perMetre: low ? 2.5 : 4, radial: 4, texels: 64, hide: coilHide.map((j) => [cc[j] / tl + 1e-4, cc[j + 1] / tl - 1e-4] as [number, number]) });
    ties.setHealth(() => 1);
    scene.add(ties.mesh);
  }
  // Rope points by 6 m cell, for quick "is a lit stretch here?" tests (the Line burns Eleni that cross it).
  const GRID = 6, pgrid = new Map<string, number[]>();
  for (let i = 0; i < pts.length; i++) { const k = `${Math.floor(pts[i].x / GRID)},${Math.floor(pts[i].z / GRID)}`; let a = pgrid.get(k); if (!a) pgrid.set(k, (a = [])); a.push(i); }
  /** The route's nodes (lamp-poles, the tree, the Well): node index, id, position and arc length. */
  const nodeInfo = route.map((id, i) => ({ i, id, x: nodes[i][0], z: nodes[i][1], s: legS[i] }));

  // ---- state along the rope ----
  const health = new Float32Array(N).fill(DIM), shown = new Uint8Array(N).fill(1), hot = new Float32Array(N);
  const ti = (s: number) => THREE.MathUtils.clamp(Math.round((s / L) * (N - 1)), 0, N - 1);
  // A house's way back to the tree: never shown, so nothing can cut, scorch, bind or light it.
  const hid = new Uint8Array(N);
  for (let i = 0; i < legS.length - 1; i++) if (!legShown(route, i)) for (let t = ti(legS[i]) + 1; t < ti(legS[i + 1]); t++) { hid[t] = 1; shown[t] = 0; }
  let visN = 0; for (let t = 0; t < N; t += 4) if (!hid[t]) visN++;
  const sOfT = (i: number) => (i / (N - 1)) * L;
  let dirty = true;
  const commit = () => {
    for (let i = 0; i < N; i++) {
      D[i * 4] = Math.round(THREE.MathUtils.clamp(health[i], 0, 1) * 255);
      if (hid[i]) shown[i] = 0;
      D[i * 4 + 1] = shown[i] ? 255 : 0;
      D[i * 4 + 2] = Math.round(THREE.MathUtils.clamp(hot[i], 0, 1) * 255);
    }
    rope.commit(); dirty = false;
  };

  // ---- one shifted stretch per leg ----
  const stretches: Stretch[] = [];
  for (let leg = 0; leg < legS.length - 1; leg++) {
    const a = legS[leg], b = legS[leg + 1], len = b - a;
    if (len < 6 || !legShown(route, leg)) continue;
    const w = Math.min(STRETCH, len * 0.6);
    const s0 = leg === 0 ? Math.min(a + 7, b - w) : a + (len - w) * 0.35, s1 = s0 + w;
    const trueXZ: Array<[number, number]> = [];
    const truePts: THREE.Vector3[] = [];
    for (let s = s0; s <= s1 + 1e-3; s += 0.25) { const p = P(s); trueXZ.push([p.x, p.z]); }
    const sh = shiftedPath(trueXZ, 11 + leg * 7, 2.3, 3);
    const shifted = sh.map(([x, z, l]) => new THREE.Vector3(x, H(x, z) + l, z));
    // The true points resampled to the shifted count (for the slide back).
    for (let i = 0; i < shifted.length; i++) { const s = s0 + (i / (shifted.length - 1)) * w; truePts.push(P(s).clone()); }
    const mesh = createLine(shifted, { perMetre: low ? 2.5 : 3.5, radial: low ? 4 : 5 });
    mesh.setHealth((s) => 0.42 + 0.2 * Math.sin(s * 0.9 + leg));
    scene.add(mesh.mesh);
    for (let i = ti(s0); i <= ti(s1); i++) shown[i] = 0;
    stretches.push({ leg, s0, s1, mesh, scar: stretches.length, trueXZ, shifted, truePts, state: "shifted", t: 0 });
  }
  const scars = createScars(stretches.map((q) => q.trueXZ), H, 0.36);
  scene.add(scars.mesh);
  // The first leg starts tied at the hut: Valin's old knot keeps the first metres alive.
  for (let i = 0; i < ti(6); i++) health[i] = 0.7;

  const wounds: Wound[] = [];
  // Mending close-up (owner, 14 Dec: show Ajire putting the rope together): a finely made piece of rope over the
  // wound while he works; its two ends close over the gap, then the main rope takes over again.
  let piece: { w: Wound; line: Line; s0: number; s1: number } | null = null;
  const openPiece = (w: Wound) => {
    const s0 = Math.max(0, w.s - 3), s1 = Math.min(L, w.s + 3), pp: THREE.Vector3[] = [];
    for (let s = s0; s <= s1 + 1e-3; s += 0.08) pp.push(P(s).clone().setY(P(s).y - 0.06 + 0.0));
    const ln = createLine(pp, { perMetre: 12, radial: 10, texels: 128 });
    scene.add(ln.mesh);
    for (let i = ti(s0); i <= ti(s1); i++) shown[i] = 0;
    piece = { w, line: ln, s0, s1 }; dirty = true;
  };
  const paintPiece = (k: number) => {
    if (!piece) return;
    const { line: ln, s0, s1, w } = piece, n = ln.texels, d = ln.data, g = w.kind === "cut" ? w.gap * (1 - k) : 0;
    for (let i = 0; i < n; i++) {
      const s = s0 + (i / (n - 1)) * (s1 - s0);
      const hv = health[ti(s)], dist = Math.abs(s - w.s);
      d[i * 4] = Math.round(THREE.MathUtils.clamp(Math.max(hv, k * (1 - dist / 3)), 0, 1) * 255);
      d[i * 4 + 1] = dist >= g ? 255 : 0;
      d[i * 4 + 2] = Math.round(THREE.MathUtils.clamp(0.45 * k * Math.exp(-dist * 1.2), 0, 1) * 255);
    }
    ln.commit();
  };
  const closePiece = () => {
    if (!piece) return;
    scene.remove(piece.line.mesh); piece.line.mesh.geometry.dispose();
    for (let i = ti(piece.s0); i <= ti(piece.s1); i++) shown[i] = 1;
    for (const w of wounds) if (w.kind === "cut") for (let i = ti(w.s - w.gap); i <= ti(w.s + w.gap); i++) shown[i] = 0;
    piece = null; dirty = true;
  };
  const fronts: Array<{ s: number; dir: number; end: number; speed: number }> = [];
  const orbs: Orb[] = [];
  const orbGeo = new THREE.IcosahedronGeometry(0.09, 1);
  const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffcf7a").multiplyScalar(4), toneMapped: true });

  const isBound = (leg: number) => !stretches.some((st) => st.leg === leg && st.state !== "bound");
  /** Nearest point on the rope where it lies on its path and is lit (for loot), within r. */
  const nearestLit = (p: THREE.Vector3, r: number): number | null => {
    let best: number | null = null, bd = r * r;
    for (let i = 0; i < pts.length; i += 2) {
      const d = (pts[i].x - p.x) ** 2 + (pts[i].z - p.z) ** 2;
      if (d < bd) { const s = cum[i] * k3, t = ti(s); if (shown[t] && health[t] > 0.6) { bd = d; best = s; } }
    }
    return best;
  };
  const nearestOnRope = (p: THREE.Vector3, r: number): number | null => {
    let best: number | null = null, bd = r * r;
    for (let i = 0; i < pts.length; i += 2) { const d = (pts[i].x - p.x) ** 2 + (pts[i].z - p.z) ** 2; if (d < bd && shown[ti(cum[i] * k3)]) { bd = d; best = cum[i] * k3; } }
    return best;
  };

  const api = {
    rope, stretches, wounds, orbs, length: L, legs: legS, point: P, nodes: nodeInfo,
    /** Is the leg after node i bound (its shifted stretch dragged home)? */
    legBound: (leg: number) => isBound(leg),
    /** A lit, healthy stretch of rope within r of p (cheap: 6 m cells). */
    litNear(p: THREE.Vector3, r: number): boolean {
      const r2 = r * r;
      for (let gx = Math.floor((p.x - r) / GRID); gx <= Math.floor((p.x + r) / GRID); gx++)
        for (let gz = Math.floor((p.z - r) / GRID); gz <= Math.floor((p.z + r) / GRID); gz++)
          for (const i of pgrid.get(`${gx},${gz}`) ?? []) {
            const q = pts[i];
            if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < r2) { const t = ti(cum[i] * k3); if (shown[t] && health[t] > 0.6) return true; }
          }
      return false;
    },
    /** Is the rope lit at (or within a metre and a half of) s? For tying a knot at a door. */
    litAround: (s: number) => [s, s - 1.5, s + 1.5, s - 3, s + 3].some((q) => q >= 0 && q <= L && shown[ti(q)] === 1 && health[ti(q)] > 0.6),
    /** The starving Line (BRIEF §5): 0 fed, 1 starving. Its glyphs dim and slow. */
    setStarve(k: number) { rope.uniforms.uGain.value = 5.0 - 2.8 * k; },
    /** 0..1: how much of the Line is on its path, lit and whole. */
    integrity() {
      let ok = 0; for (let i = 0; i < N; i += 4) if (!hid[i] && shown[i] && health[i] > 0.6) ok++;
      return ok / Math.max(1, visN);
    },
    /** The shifted stretch Ajire can bind from p (within 2.6 m of any of its coils). */
    stretchNear(p: THREE.Vector3): Stretch | null {
      for (const st of stretches) if (st.state === "shifted") for (let i = 0; i < st.shifted.length; i += 3) if (Math.hypot(st.shifted[i].x - p.x, st.shifted[i].z - p.z) < 2.6) return st;
      return null;
    },
    woundNear(p: THREE.Vector3): Wound | null {
      let best: Wound | null = null, bd = 3.2;
      for (const w of wounds) { const q = P(w.s); const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = w; } }
      return best;
    },
    /** Start binding a stretch: it slides back onto its scar over `dur` s; returns when it lands via update(). */
    bind(st: Stretch) { if (st.state === "shifted") { st.state = "binding"; st.t = 0; } },
    /** A Severer's blade at s: a gap opens and the glyphs die for a few metres either side. */
    cut(s: number) {
      if (wounds.some((w) => Math.abs(w.s - s) < 3)) return;
      wounds.push({ s, kind: "cut", gap: 0.5, mend: 0 });
      for (let i = ti(s - 4); i <= ti(s + 4); i++) health[i] = Math.min(health[i], Math.abs(sOfT(i) - s) < 2 ? 0 : 0.45);
      for (let i = ti(s - 0.5); i <= ti(s + 0.5); i++) shown[i] = 0;
      dirty = true;
    },
    /** An orb's scorch at s: the glyphs flicker red there until mended. */
    scorch(s: number) {
      if (wounds.some((w) => Math.abs(w.s - s) < 3)) return;
      wounds.push({ s, kind: "scorch", gap: 0, mend: 0 });
      for (let i = ti(s - 2.5); i <= ti(s + 2.5); i++) health[i] = Math.min(health[i], 0.5);
      dirty = true;
    },
    /** Mend progress on a wound (0..1); at 1 it closes and the glyphs relight outward from it. */
    mend(w: Wound, k: number) {
      if (!piece || piece.w !== w) { closePiece(); openPiece(w); }
      paintPiece(k);
      piece!.line.update(performance.now() / 1000);
      w.mend = k;
      if (w.kind === "cut") {
        const g = w.gap * (1 - k);
        for (let i = ti(w.s - 0.5); i <= ti(w.s + 0.5); i++) shown[i] = Math.abs(sOfT(i) - w.s) >= g ? 1 : 0;
      }
      for (let i = ti(w.s - 1.2); i <= ti(w.s + 1.2); i++) hot[i] = Math.max(hot[i], 0.6 * k);
      if (k >= 1) {
        wounds.splice(wounds.indexOf(w), 1);
        closePiece();
        for (let i = ti(w.s - 0.6); i <= ti(w.s + 0.6); i++) { shown[i] = 1; hot[i] = 0; }
        const leg = legOf(w.s), end = isBound(leg) ? 1 : DIM;
        fronts.push({ s: w.s, dir: 1, end: w.s + 5, speed: 9 }, { s: w.s, dir: -1, end: w.s - 5, speed: 9 });
        void end;
      }
      dirty = true;
    },
    /** Stop a mend part-way (he was hit): the close-up piece goes, the gap stays. */
    cancelMend() { closePiece(); },
    /** Arc length of the rope point nearest p (any state) within r, or null. */
    nearestOnRope,
    /** A Thread orb dropped at p: it hops onto a lit rope nearby and slides toward s (Ajire's nearest point). */
    drop(p: THREE.Vector3, value = 1) {
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.position.copy(p).setY(p.y + 0.9);
      scene.add(m);
      const s = nearestLit(p, 8);
      orbs.push({ mesh: m, mode: s === null ? "wait" : "hop", s: s ?? 0, t: 0, from: m.position.clone(), to: s === null ? m.position.clone() : P(s).clone().setY(P(s).y + 0.25), value });
    },
    /** Next objective: the first shifted stretch in order, else the nearest wound, else the Well. */
    objective(from: THREE.Vector3): { p: THREE.Vector3; kind: "stretch" | "wound" | "well"; st?: Stretch } {
      const st = stretches.find((q) => q.state !== "bound");
      if (st) { const i = Math.floor(st.shifted.length / 2); return { p: st.shifted[i].clone(), kind: "stretch", st }; }
      let bw: Wound | null = null, bd = 1e9;
      for (const w of wounds) { const d = P(w.s).distanceTo(from); if (d < bd) { bd = d; bw = w; } }
      if (bw) return { p: P(bw.s).clone(), kind: "wound" };
      const [wx, wz] = layout.deepWell; return { p: new THREE.Vector3(wx, H(wx, wz), wz), kind: "well" };
    },
    allBound: () => stretches.every((q) => q.state === "bound"),
    /** Per frame. Returns events: stretches that landed, Thread collected. */
    update(dt: number, t: number, ajire: THREE.Vector3): { landed: Stretch[]; thread: number } {
      const landed: Stretch[] = [];
      let thread = 0;
      for (const st of stretches) {
        if (st.state === "binding") {
          st.t += dt / 1.0;
          const k = THREE.MathUtils.smootherstep(Math.min(1, st.t), 0, 1);
          const pts2 = st.shifted.map((p, i) => p.clone().lerp(st.truePts[i], k).setY(THREE.MathUtils.lerp(p.y, st.truePts[i].y, k) + Math.sin(k * Math.PI) * 0.25));
          st.mesh.mesh.geometry.dispose();
          const curve = new THREE.CatmullRomCurve3(pts2.map((p) => p.clone().setY(p.y + 0.06)), false, "centripetal", 0.5);
          st.mesh.mesh.geometry = new THREE.TubeGeometry(curve, Math.max(8, Math.round(curve.getLength() * 5)), 0.06, 6, false);
          scars.setGain(st.scar, 1.2 * (1 - k));
          if (st.t >= 1) {
            st.state = "bound";
            scene.remove(st.mesh.mesh); scars.setGain(st.scar, 0);
            st.mesh.mesh.geometry.dispose();
            for (let i = ti(st.s0); i <= ti(st.s1); i++) shown[i] = 1;
            const mid = (st.s0 + st.s1) / 2, a = legS[st.leg], b = legS[st.leg + 1];
            for (let i = ti(st.s0); i <= ti(st.s1); i++) { health[i] = 1; hot[i] = 0.8; }
            fronts.push({ s: st.s1, dir: 1, end: b, speed: 16 }, { s: st.s0, dir: -1, end: a, speed: 16 });
            void mid;
            landed.push(st);
            dirty = true;
          }
        } else if (st.state === "shifted") {
          // The tangled coils draw within 50 m of Ajire (each is a draw); its gold scar shows out to 80 m.
          const d = Math.hypot(st.shifted[0].x - ajire.x, st.shifted[0].z - ajire.z), near = d < 50;
          st.mesh.mesh.visible = near; scars.setGain(st.scar, d < 80 ? 1.2 : 0);
          if (near) st.mesh.update(t);
        }
      }
      scars.update(t);
      // Relight fronts: the glyphs come alive as a hot front runs along the leg.
      for (let f = fronts.length - 1; f >= 0; f--) {
        const fr = fronts[f];
        const s2 = fr.s + fr.dir * fr.speed * dt;
        const lo = Math.min(fr.s, s2), hi = Math.max(fr.s, s2);
        for (let i = ti(lo); i <= ti(hi); i++) { if (!wounds.some((w) => Math.abs(sOfT(i) - w.s) < 2.2)) health[i] = 1; hot[i] = 1; }
        fr.s = s2;
        if ((fr.dir > 0 && fr.s >= fr.end) || (fr.dir < 0 && fr.s <= fr.end)) fronts.splice(f, 1);
        dirty = true;
      }
      // Hot texels cool off.
      let anyHot = false;
      for (let i = 0; i < N; i++) if (hot[i] > 0) { hot[i] = Math.max(0, hot[i] - dt * 1.6); anyHot = true; }
      if (anyHot) dirty = true;
      // Scorched stretches flicker (texel health wobble is in the shader; nothing to do here).
      // Thread orbs.
      for (let o = orbs.length - 1; o >= 0; o--) {
        const ob = orbs[o];
        ob.t += dt;
        const target = ajire.clone().setY(ajire.y + 0.9);
        if (ob.mode === "hop") {
          const k = Math.min(1, ob.t / 0.35);
          ob.mesh.position.lerpVectors(ob.from, ob.to, k).setY(THREE.MathUtils.lerp(ob.from.y, ob.to.y, k) + Math.sin(k * Math.PI) * 0.8);
          if (k >= 1) { ob.mode = "slide"; ob.t = 0; }
        } else if (ob.mode === "slide") {
          const sA = nearestOnRope(ajire, 9999) ?? ob.s;
          const step = 14 * dt * Math.sign(sA - ob.s);
          if (Math.abs(sA - ob.s) < Math.abs(step) + 1.5 || ob.mesh.position.distanceTo(target) < 3) { ob.mode = "fly"; ob.t = 0; ob.from.copy(ob.mesh.position); }
          else { ob.s += step; P(ob.s, ob.mesh.position); ob.mesh.position.y += 0.22; }
        } else if (ob.mode === "wait") {
          ob.mesh.position.y = ob.from.y + Math.sin(t * 3 + o) * 0.08;
          if (ob.mesh.position.distanceTo(target) < 9) { ob.mode = "fly"; ob.t = 0; ob.from.copy(ob.mesh.position); }
        } else {
          const k = Math.min(1, ob.t / 0.3);
          ob.mesh.position.lerpVectors(ob.from, target, k * k);
          if (k >= 1) { scene.remove(ob.mesh); orbs.splice(o, 1); thread += ob.value; }
        }
        ob.mesh.rotation.y += dt * 4;
      }
      if (dirty) commit();
      rope.update(t); ties?.update(t);
      return { landed, thread };
    },
    /** Rope points for enemies (Severers pick a lit point to cut): s of a random lit spot near p. */
    litSpotNear(p: THREE.Vector3, r: number): number | null {
      const cands: number[] = [];
      for (let i = 0; i < pts.length; i += 6) { const d = Math.hypot(pts[i].x - p.x, pts[i].z - p.z); if (d < r) { const s = cum[i] * k3, q = ti(s); if (shown[q] && health[q] > 0.6 && !wounds.some((w) => Math.abs(w.s - s) < 6)) cands.push(s); } }
      return cands.length ? cands[Math.floor(Math.random() * cands.length)] : null;
    },
    /** Is the Line lit at s? */
    litAt: (s: number) => shown[ti(s)] === 1 && health[ti(s)] > 0.6,
    dispose() {
      scene.remove(rope.mesh); rope.mesh.geometry.dispose();
      if (ties) { scene.remove(ties.mesh); ties.mesh.geometry.dispose(); }
      for (const st of stretches) { scene.remove(st.mesh.mesh); st.mesh.mesh.geometry.dispose(); }
      scene.remove(scars.mesh); scars.mesh.geometry.dispose();
      for (const ob of orbs) scene.remove(ob.mesh);
    },
    setColourblind(on: boolean) { (rope.uniforms.uDamaged.value as THREE.Color).set(on ? "#4aa0ff" : "#ff4a1c"); },
  };
  commit();
  return api;
}
export type LinePlay = ReturnType<typeof createLinePlay>;
