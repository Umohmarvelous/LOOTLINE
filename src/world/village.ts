// The village placed from src/world/layout.json on the terrain collider: houses (levels of detail, doors facing the
// Acacia Tree), the Meshy landmarks (Acacia, baobabs, Deep Well, shrine) and savanna trees. Houses, props and trees draw
// through LodBatches (one draw per material: per-instance culling and distance levels, src/world/lodbatch.ts) and cast
// shadows from fixed-detail casters into the cached shadow map (src/world/shadows.ts).
import * as THREE from "three";
import { gltfLoader } from "../render/renderer";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makePaintMaterial, PAINT_STYLE } from "./paint";
import { SHADOW_LAYER } from "./lodset";
import { LodBatch, type BatchSet } from "./lodbatch";
import type { Terrain } from "./terrain";
import layout from "./layout.json";

/**
 * Door direction of each house model in its own space (degrees from +Z toward +X): the centre of the opening found by
 * raycasting (hut1 15°, hut2 46°, hut4 13°); the royal house's door is on its +X side (studio renders, 14 Dec).
 */
const DOOR: Record<string, number> = { hut1: 15, hut2: 46, hut3: 0, hut4: 13, stylized_desert_house: 90 };
/**
 * Height (m, model space) at which to look for the doorway: hut3 stands on stilts (door on the platform); the royal
 * house model is small at scale 1 (2.6 m wide, door 1 m tall).
 */
const DOOR_Y: Record<string, number> = { hut3: 2.3, stylized_desert_house: 0.5 };
/** Widest doorway glow (m, model space): hut3's slatted front reads as one wide opening to the raycast. */
const DOOR_MAX_W = 1.3;
/**
 * Doors that are closed panels, not openings (the raycast cannot find them): yaw (deg), width, bottom and top (m), from
 * the studio renders. The glow card sits just in front of the panel.
 */
const DOOR_FIXED: Record<string, { yaw: number; width: number; bottom: number; top: number }> = {
  stylized_desert_house: { yaw: 82, width: 0.42, bottom: 0.05, top: 1.1 },
};
/** Model footprint in metres at scale 1 (the size the slimming tool baked). */
const FOOT: Record<string, number> = { hut1: 8, hut2: 7, hut3: 7, hut4: 8, stylized_desert_house: 6.75 };
/** Distance bands (m) for the house and tree levels of detail (budget pass, 15 Dec: hut1's near level is 34k). */
const HOUSE_LOD = [20, 80, 200, Infinity], TREE_LOD = [40, 120, Infinity]; // huts' lod3: the overview (tools/cluster_lod.mjs)

// Wall paint per house type (linear multipliers on the mud colour).
const WALLS: Record<string, number[][]> = {
  common: [[1, 1, 1], [0.92, 0.84, 0.78], [1.06, 0.98, 0.9], [0.86, 0.74, 0.66], [1.1, 1.04, 0.96]],
  elder: [[1.28, 1.22, 1.12], [1.2, 1.16, 1.08]],
  priest: [[1.35, 1.3, 1.22]],
  opening: [[0.95, 0.88, 0.8]],
  royal: [[1, 1, 1]],
};

/** A cheap far stand-in for a hut model: a mud cylinder under a thatch cone fitted to its bounds (hut paint classes). */
function granaryFar(src: THREE.BufferGeometry, local: THREE.Matrix4): THREE.BufferGeometry {
  const box = new THREE.Box3().setFromBufferAttribute(src.attributes.position as THREE.BufferAttribute).applyMatrix4(local);
  const w = Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2, H = box.max.y - box.min.y;
  const wall = new THREE.CylinderGeometry(w * 0.82, w * 0.86, H * 0.5, 9, 1, true).translate(0, H * 0.25, 0);
  const roof = new THREE.ConeGeometry(w * 1.08, H * 0.5, 9, 1, true).translate(0, H * 0.75, 0);
  const tag = (g: THREE.BufferGeometry, cls: number) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([0.8, cls / 5, 0.5, 0], i * 4); g.setAttribute("_paint", new THREE.BufferAttribute(a, 4)); g.deleteAttribute("uv"); return g; };
  return mergeGeometries([tag(wall.toNonIndexed(), 0), tag(roof.toNonIndexed(), 1)])!;
}

/** Compound walls, granary spots and prop spots for every house in layout.json. */
function buildCompounds(terrain: Terrain, paint: THREE.Material, rnd: () => number) {
  const h = terrain.heightAt;
  let P: number[] = [], N: number[] = [], A: number[] = [], I: number[] = [];
  const walls: Array<{ geometry: THREE.BufferGeometry; tint: THREE.Color }> = [];
  const gates: Array<{ x: number; z: number; yaw: number; width: number; height: number; royal: boolean }> = [];
  const colliders: Collider[] = [], propColliders: Collider[] = [], granaries: THREE.Matrix4[] = [];
  const props: Record<string, THREE.Matrix4[]> = {};
  const S = layout.streets;
  const streetDist = (x: number, z: number) => {
    let d = Math.abs(Math.hypot(x, z) - S.ring);
    for (const [dx, dz] of S.radials as number[][]) { const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n, t = Math.max(0, x * ux + z * uz); d = Math.min(d, Math.hypot(x - ux * t, z - uz * t)); }
    return d;
  };
  const blocked = (x: number, z: number, self: { pos: number[] }) => {
    if (streetDist(x, z) < S.width / 2 + 1.2) return true;
    for (const b of layout.buildings) if (b !== self && Math.hypot(x - b.pos[0], z - b.pos[1]) < b.size * 0.6 + 2) return true;
    if (Math.hypot(x - layout.deepWell[0], z - layout.deepWell[1]) < 6 || Math.hypot(x, z) < 12) return true;
    return false;
  };
  const prop = (kind: string, x: number, z: number, yaw: number, s = 1, r = 0) => {
    (props[kind] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, h(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)));
    if (r > 0) propColliders.push({ x, z, r });
  };
  for (const b of layout.buildings) {
    const [bx, bz] = b.pos, royal = b.type === "royal";
    const Rw = b.size * 0.5 + (royal ? 7.5 : 5.5) + rnd() * 1.5;      // wall radius from the house centre
    const door = Math.atan2(-bz, -bx);                                  // the opening faces the Acacia
    const gap = royal ? 0.55 : 0.75;                                    // half-width of the opening (rad)
    const H = royal ? 1.9 : 1.45 + rnd() * 0.3, T = 0.38;               // wall height and thickness (m)
    // Laterite mud plaster: duller and redder than the hut paint, each compound a little different (linear multiplier).
    const tint = [0.66 + rnd() * 0.08, 0.5 + rnd() * 0.06, 0.44 + rnd() * 0.05];
    // Wall: segments round the arc, skipped where a street, another house or the well is in the way.
    const SEG = Math.ceil((Rw * Math.PI * 2) / 0.9);
    // Radius and height as smooth functions of the angle, so neighbouring segments meet without steps.
    const rOf = (a: number) => Rw + Math.sin(a * 3 + bx) * 0.4 + Math.sin(a * 11 + bz) * 0.08;
    const hOf = (a: number) => H * (0.95 + 0.06 * Math.sin(a * 5 + bz) + 0.03 * Math.sin(a * 17 + bx));
    for (let k = 0; k < SEG; k++) {
      const a0 = door + gap + (k / SEG) * (Math.PI * 2 - 2 * gap), a1 = door + gap + ((k + 1) / SEG) * (Math.PI * 2 - 2 * gap);
      const am = (a0 + a1) / 2;
      const mx = bx + Math.cos(am) * rOf(am), mz = bz + Math.sin(am) * rOf(am);
      if (blocked(mx, mz, b)) continue;
      // A box segment: inner/outer at a0 and a1, bottom sunk 0.2 m, the inner top edge a little lower (a rounded cap).
      const pts: number[][] = [];
      for (const a of [a0, a1]) for (const [dr, top] of [[-T / 2, 0.96], [T / 2, 1]]) {
        const rad = rOf(a) + dr, x = bx + Math.cos(a) * rad, z = bz + Math.sin(a) * rad, y = h(x, z);
        pts.push([x, y - 0.2, z], [x, y + hOf(a) * top, z]);
      }
      // pts: 0/1 inner a0 bottom/top, 2/3 outer a0, 4/5 inner a1, 6/7 outer a1. AO: darker near the ground.
      const quad = (q: number[], n: number[]) => {
        const base = P.length / 3;
        for (const i of q) { P.push(...pts[i]); N.push(...n); A.push(i % 2 === 0 ? 0.45 : 0.72, 0, ((bx * 0.013 + bz * 0.007) % 1 + 1) % 1); }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      const out = [Math.cos(am), 0, Math.sin(am)], inn = [-Math.cos(am), 0, -Math.sin(am)];
      quad([2, 6, 7, 3], out); quad([4, 0, 1, 5], inn); quad([1, 3, 7, 5], [0, 1, 0]);
      colliders.push({ x: mx, z: mz, r: 0.55 });
    }
    // This compound's wall: one geometry, its tint as the copy's colour in the paint batch (culled per compound).
    if (I.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      // _paint per vertex: (exposure AO, class / 5 → 0 = mud wall, random) as the hut paint expects (src/world/paint.ts).
      const pa = new Float32Array((A.length / 3) * 4);
      for (let v = 0; v < A.length / 3; v++) pa.set([A[v * 3], A[v * 3 + 1], A[v * 3 + 2], 0], v * 4);
      g.setAttribute("_paint", new THREE.BufferAttribute(pa, 4));
      g.setIndex(I);
      walls.push({ geometry: g, tint: new THREE.Color(tint[0], tint[1], tint[2]) });
    }
    P = []; N = []; A = []; I = [];
    // The gate (owner, 15 Dec: "design the gates as wooden frame"): a wooden frame of two posts and a lintel standing in
    // the compound's opening, on the wall's line, facing the Acacia; wider and taller at a royal compound.
    { const gx = bx + Math.cos(door) * rOf(door), gz = bz + Math.sin(door) * rOf(door);
      if (streetDist(gx, gz) > S.width / 2 + 0.4) gates.push({ x: gx, z: gz, yaw: -door + Math.PI / 2, width: royal ? 3.8 : 3.0, height: royal ? 3.1 : 2.6, royal }); }
    // Granaries inside the wall, behind the house (away from the opening).
    for (let g = 0; g < (royal ? 2 : rnd() < 0.7 ? 1 : 2); g++) {
      const a = door + Math.PI + (g === 0 ? 0.9 : -0.9) + (rnd() - 0.5) * 0.4, d = b.size * 0.5 + 3.2;
      const x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d;
      if (blocked(x, z, b)) continue;
      granaries.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h(x, z) + 0.15, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(0.34, 0.36, 0.34)));
    }
    // Pots by the house, a hearth with its cooking pot in the yard, sometimes a tool leaning or lying.
    const ya = door + (rnd() - 0.5) * 0.6, yd = b.size * 0.5 + 2.2;
    for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) {
      const a = ya + 0.5 + k * 0.22, x = bx + Math.cos(a) * (yd - 0.6), z = bz + Math.sin(a) * (yd - 0.6);
      if (!blocked(x, z, b)) prop("pot", x, z, rnd() * 6.28, 0.75 + rnd() * 0.5, 0.35);
    }
    { const a = ya - 0.7, d = yd + 1.6, x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d; if (!blocked(x, z, b)) prop("cauldron", x, z, rnd() * 6.28, 1, 0.45); }
    if (rnd() < 0.45) { const a = ya + 1.6, d = yd + 2.5, x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d; if (!blocked(x, z, b)) prop(rnd() < 0.5 ? "fork" : "shovel", x, z, rnd() * 6.28); }
  }
  // Market: carts, barrels and crates round the stalls' spot.
  const mk = layout.props.find((p) => p.kind === "market");
  if (mk) for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + rnd() * 0.3, d = 6 + rnd() * 9, x = mk.pos[0] + Math.cos(a) * d, z = mk.pos[1] + Math.sin(a) * d;
    if (streetDist(x, z) < S.width / 2 + 0.8) continue;
    const kind = k % 5 === 0 ? "cart" : k % 2 ? "barrel" : "crate";
    prop(kind, x, z, rnd() * 6.28, kind === "cart" ? 1 : 0.85 + rnd() * 0.3, kind === "cart" ? 1.2 : 0.5);
  }
  void paint;
  return { walls, colliders, propColliders, granaries, props, gates };
}

/** The village props (tools/import_rocks.mjs): clay pots in the hut paint, wood in the wood paint, iron plain dark. */
async function loadProps(loader: ReturnType<typeof gltfLoader>, paint: THREE.Material, props: Record<string, THREE.Matrix4[]>, batchFor: (m: THREE.Material, name: string) => LodBatch): Promise<Record<string, BatchSet>> {
  const CLASS: Record<string, number> = { pot: 0, cart: 2, barrel: 2, crate: 2, fork: 2, shovel: 2 };
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2623, metalness: 0.55, roughness: 0.6 });
  // Near levels only close up: the cart's is 16k triangles, the cauldron's 9k (budget pass, 15 Dec).
  const BANDS: Record<string, number[]> = { pot: [12, 45, 90], cauldron: [5, 35, 80], cart: [6, 50, 150], barrel: [10, 50, 140], crate: [10, 50, 140], fork: [8, 35, 60], shovel: [8, 35, 60] };
  const out: Record<string, BatchSet> = {};
  await Promise.all(Object.entries(props).map(async ([kind, mats]) => {
    const gl = await loader.loadAsync(`./assets/props/${kind}.glb`);
    const levels = ["lod0", "lod1", "lod2"].map((l, k) => {
      let m: THREE.Mesh | undefined;
      gl.scene.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh && (o.name === l || o.parent?.name === l)) m = o as THREE.Mesh; });
      m!.updateWorldMatrix(true, false);
      const geometry = m!.geometry;
      if (kind in CLASS && !geometry.attributes._paint) {
        const n = geometry.attributes.position.count, a = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) a.set([0.85, CLASS[kind] / 5, (i % 97) / 97, 0], i * 4);
        geometry.setAttribute("_paint", new THREE.BufferAttribute(a, 4));
      }
      return { geometry, local: m!.matrixWorld.clone(), maxDist: BANDS[kind][k] };
    });
    out[kind] = batchFor(kind in CLASS ? paint : iron, kind in CLASS ? "paint" : "iron").add(levels, mats, kind === "pot" ? mats.map(() => new THREE.Color(0.95, 0.8, 0.72)) : kind in CLASS ? mats.map(() => new THREE.Color(1, 1, 1)) : undefined);
  }));
  return out;
}

function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/** A doorway in world space: centre of the opening, outward normal, size in metres. */
export interface Door { pos: THREE.Vector3; normal: THREE.Vector3; width: number; height: number; bottom: number }

/**
 * Finds a house model's doorway by raycasting its geometry from outside at hip height: the wall radius from rays
 * beside the door, then the angles and heights where a ray gets past the wall. Model space, metres.
 */
function measureDoor(geo: THREE.BufferGeometry, local: THREE.Matrix4, yawDeg: number, y0 = 1, fixed?: { yaw: number; width: number; bottom: number; top: number }) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(local);
  mesh.matrixWorld.copy(local);
  const rc = new THREE.Raycaster();
  const FAR = 16;
  const dirAt = (deg: number) => { const a = THREE.MathUtils.degToRad(deg); return new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); };
  const hitR = (deg: number, y: number) => {
    const d = dirAt(deg);
    rc.set(d.clone().multiplyScalar(FAR).setY(y), d.clone().negate());
    rc.far = FAR * 2;
    const h = rc.intersectObject(mesh, false)[0];
    return h ? FAR - h.distance : -FAR;
  };
  if (fixed) { // panel surface at the door centre; +0.2 so the card (set back 0.18) lands just in front of it
    const r = hitR(fixed.yaw, (fixed.bottom + fixed.top) / 2);
    return { r: r + 0.2, yaw: THREE.MathUtils.degToRad(fixed.yaw), width: fixed.width, top: fixed.top, bottom: fixed.bottom, found: r > 0 };
  }
  const side = [-50, -35, 35, 50].map((o) => hitR(yawDeg + o, y0)).filter((r) => r > 0.3).sort((a, b) => a - b);
  const R = side.length ? side[Math.floor(side.length / 2)] : 3;
  const open = (deg: number, y = y0) => hitR(deg, y) < R - 0.7;
  let c = yawDeg;
  if (!open(c)) for (let o = 1; o <= 20; o++) { if (open(yawDeg + o)) { c = yawDeg + o; break; } if (open(yawDeg - o)) { c = yawDeg - o; break; } }
  let lo = 0, hi = 0;
  while (lo < 40 && open(c - lo - 1)) lo++;
  while (hi < 40 && open(c + hi + 1)) hi++;
  const centre = c + (hi - lo) / 2, half = THREE.MathUtils.degToRad((lo + hi) / 2 + 0.5);
  let top = y0, bottom = y0;
  while (top < y0 + 3 && open(centre, top + 0.05)) top += 0.05;
  while (bottom > 0.02 && open(centre, bottom - 0.05)) bottom -= 0.05;
  const rad = THREE.MathUtils.degToRad(centre);
  // Radius at the door itself (the frame can stand proud of the wall).
  const rd = Math.max(...[-1, 1].map((s) => hitR(centre + s * ((lo + hi) / 2 + 2), y0)).filter((r) => r > 0.8), R * 0.9);
  return { r: rd, yaw: rad, width: 2 * R * Math.sin(half), top, bottom, found: open(centre) };
}

/** A round obstacle on the ground (house wall, tree trunk, landmark): centre and radius in metres. */
export interface Collider { x: number; z: number; r: number }
/** Ajire's own hut (A0) for the opening film: its near level, where it stands, its doorway and wall radius. */
export interface Home { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; door: Door; wallR: number; material: THREE.Material }
export interface Village { group: THREE.Group; doors: Door[]; colliders: Collider[]; home: Home | null; update(camera: THREE.Camera): void; stats(): Record<string, unknown>;
  /** Repaint a house's rank (0 common, 1 elder, 2 priest): the Daily Seed swaps some. */
  setRank(id: string, rank: number): void }

/**
 * Radius of a mesh near its base (model space): the given quantile of the horizontal distances of the vertices in the
 * bottom `below` metres. Trunks use a middle quantile so root flares and low branches do not make the wall too wide.
 */
function baseRadius(m: THREE.Mesh, local: THREE.Matrix4, below: number, q: number): number {
  const p = m.geometry.attributes.position, v = new THREE.Vector3(), rs: number[] = [];
  let minY = Infinity;
  for (let i = 0; i < p.count; i++) minY = Math.min(minY, v.fromBufferAttribute(p, i).applyMatrix4(local).y);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(local); if (v.y - minY < below) rs.push(Math.hypot(v.x, v.z)); }
  rs.sort((a, b) => a - b);
  return rs.length ? rs[Math.floor((rs.length - 1) * q)] : 0.5;
}

export async function buildVillage(renderer: THREE.WebGLRenderer, terrain: Terrain, opts: { royalScale?: number } = {}): Promise<Village> {
  const loader = gltfLoader(renderer);
  const group = new THREE.Group();
  group.name = "village";
  const paint = makePaintMaterial(terrain.albedo);
  const load = (n: string) => loader.loadAsync(`./assets/models/${n}.glb`);
  const firstMesh = (s: THREE.Object3D, name?: string): THREE.Mesh => {
    let m: THREE.Mesh | undefined;
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh && !m && (!name || o.name.includes(name) || o.parent?.name.includes(name))) m = o as THREE.Mesh; });
    return m as THREE.Mesh;
  };
  /** World matrix of a mesh inside its GLB (quantized meshes carry their dequantization in the node transform). */
  const local = (m: THREE.Mesh) => { m.updateWorldMatrix(true, false); return m.matrixWorld.clone(); };

  const huts = ["hut1", "hut2", "hut3", "hut4"];
  const [g1, g2, g3, g4, royal, acacia, baobab, well, shrine, bigtree] = await Promise.all([...huts.map(load), load("royal_house"), load("acacia"), load("baobab"), load("well"), load("shrine"),
    loader.loadAsync("./assets/props/bigtree.glb")]);
  const hutGltf: Record<string, THREE.Object3D> = { hut1: g1.scene, hut2: g2.scene, hut3: g3.scene, hut4: g4.scene };

  const place = (x: number, z: number, yawDeg: number, scale: number, sink = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.heightAt(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yawDeg)), new THREE.Vector3(scale, scale, scale));
  const faceCentre = (x: number, z: number, model: string) => THREE.MathUtils.radToDeg(Math.atan2(-x, -z)) - DOOR[model];

  // ---- one batch per material: every house, granary, prop and tree that shares it is one draw ----
  const batches = new Map<THREE.Material, LodBatch>();
  const batchFor = (m: THREE.Material, name: string) => { let b = batches.get(m); if (!b) { b = new LodBatch(m, name); batches.set(m, b); } return b; };

  // ---- houses ----
  const sets: Record<string, BatchSet> = {};
  const counts: Record<string, number> = {};
  const doors: Door[] = [];
  const doorInfo: Record<string, ReturnType<typeof measureDoor>> = {};
  const colliders: Collider[] = [];
  let home: Home | null = null;
  const rankAt = new Map<string, { batch: LodBatch; set: BatchSet; i: number }>();
  const at = (m: THREE.Matrix4) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(p, q, sc); return { x: p.x, z: p.z, s: sc.x }; };
  const rnd = rng(7);
  for (const model of [...huts, "stylized_desert_house"]) {
    const bs = layout.buildings.filter((b) => b.model === model);
    if (!bs.length) continue;
    counts[model] = bs.length;
    const mats = bs.map((b) => {
      const s = model === "stylized_desert_house" ? Math.min(b.size / FOOT[model], 1.45) * (opts.royalScale ?? 1) : b.size / FOOT[model];
      return place(b.pos[0], b.pos[1], faceCentre(b.pos[0], b.pos[1], model), s, 0.05);
    });
    const royalHouse = model === "stylized_desert_house";
    const src = royalHouse ? [firstMesh(royal.scene)] : ["lod0", "lod1", "lod2", "lod3"].map((n) => firstMesh(hutGltf[model], n) ?? firstMesh(hutGltf[model], "lod1"));
    // One level per distinct mesh (a model without a level reuses the one before it for that band too).
    const levels: Array<{ geometry: THREE.BufferGeometry; local: THREE.Matrix4; maxDist: number }> = [];
    HOUSE_LOD.forEach((maxDist, k) => {
      const m = src[Math.min(k, src.length - 1)], last = levels[levels.length - 1];
      if (last && last.geometry === m.geometry) last.maxDist = maxDist; else levels.push({ geometry: m.geometry, local: local(m), maxDist });
    });
    const colors = bs.map((b) => { const pal = WALLS[b.type] ?? WALLS.common; const c = pal[Math.floor(rnd() * pal.length)]; return new THREE.Color(c[0], c[1], c[2]); });
    const casterSrc = src[Math.min(1, src.length - 1)];
    // The huts' walls are painted (src/world/paint.ts wallArt): flag their geometry (_paint.w = 1) and give every house
    // its own design: one of five patterns, a palette, a seed, and its rank (elders and priests carry more).
    if (!royalHouse) for (const L of levels) { const pa = L.geometry.getAttribute("_paint") as THREE.BufferAttribute; if (pa) { for (let i = 0; i < pa.count; i++) pa.setW(i, 1); pa.needsUpdate = true; } }
    const styles = bs.map((b) => {
      let h = 0; for (const ch of b.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const r = rng(1 + (h % 2147483000));
      const pat = 1 + Math.floor(r() * 5), pal = Math.floor(r() * 3), seed = r();
      const rank = b.type === "elder" ? 1 : b.type === "priest" ? 2 : 0;
      return [pat / 5, pal / 2, seed, rank / 2];
    });
    const set = batchFor(royalHouse ? src[0].material as THREE.Material : paint, royalHouse ? "royal" : "paint").add(levels, mats, royalHouse ? undefined : colors, { geometry: casterSrc.geometry, local: local(casterSrc) }, royalHouse ? undefined : styles);
    sets[model] = set;
    if (!royalHouse) bs.forEach((b, i) => rankAt.set(b.id, { batch: batchFor(paint, "paint"), set, i }));
    const d = measureDoor(src[0].geometry, local(src[0]), DOOR[model], DOOR_Y[model] ?? 1, DOOR_FIXED[model]);
    if (!d.found) console.warn(`village: no doorway found on ${model}`);
    doorInfo[model] = d;
    // Walls: the round huts by their wall radius at hip height; the boxy royal house by most of its half-width.
    const wallR = royalHouse ? baseRadius(src[0], local(src[0]), 1.0, 0.75) : baseRadius(src[0], local(src[0]), 1.5, 0.5);
    mats.forEach((m) => { const c = at(m); colliders.push({ x: c.x, z: c.z, r: wallR * c.s }); });
    mats.forEach((m) => {
      const out = new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw));
      const pos = new THREE.Vector3().copy(out).multiplyScalar(d.r).setY((d.top + d.bottom) / 2).applyMatrix4(m);
      const normal = out.transformDirection(m);
      const s = new THREE.Vector3().setFromMatrixScale(m).x;
      doors.push({ pos, normal, width: Math.min(d.width, DOOR_MAX_W) * s, height: (d.top - d.bottom) * s, bottom: d.bottom * s });
    });
    const hi = bs.findIndex((b) => b.id === "A0");
    if (hi >= 0) home = { geometry: src[0].geometry, matrix: new THREE.Matrix4().multiplyMatrices(mats[hi], local(src[0])), door: doors[doors.length - bs.length + hi], wallR: wallR * at(mats[hi]).s, material: paint };
  }

  // ---- compounds (realism pass, 14 Dec) ----
  // West African savanna compounds: the houses of a family face a shared yard inside a curved mud wall, entered by one
  // opening (here toward the Acacia and the street); slim round granaries stand in the yard; water and storage pots by
  // the door; a cooking pot on hearth stones. (Sources on the plan page.) Royal houses: wider walls, two granaries.
  const comp = buildCompounds(terrain, paint, rng(31));
  const I4 = new THREE.Matrix4();
  comp.walls.forEach((w, i) => { sets[`wall${i}`] = batchFor(paint, "paint").add([{ geometry: w.geometry, local: I4, maxDist: 260 }], [I4], [w.tint]); });
  colliders.push(...comp.colliders);
  {
    // A granary is a third the size of a hut: hut1's far level (1,547 triangles) is enough up close.
    const g2 = firstMesh(hutGltf.hut1, "lod2") ?? firstMesh(hutGltf.hut1, "lod1");
    // Beyond 30 m: a mud cylinder under a thatch cone (about 60 triangles), sized like hut1 at granary scale.
    const far = granaryFar(g2.geometry, local(g2));
    sets.granary = batchFor(paint, "paint").add([{ geometry: g2.geometry, local: local(g2), maxDist: 30 }, { geometry: far, local: new THREE.Matrix4(), maxDist: 260 }], comp.granaries, comp.granaries.map(() => new THREE.Color(0.92, 0.86, 0.8)));
    comp.granaries.forEach((m) => { const c = at(m); colliders.push({ x: c.x, z: c.z, r: 3.1 * c.s }); });
  }
  const propSets = await loadProps(loader, paint, comp.props, batchFor);
  for (const [k, v] of Object.entries(propSets)) sets[k] = v;
  // ---- gates: posts from a dead quiver-tree trunk, the lintel a dead log (Poly Haven, CC0; tools/import_polyhaven.mjs) ----
  {
    const [tr, lg] = await Promise.all([loader.loadAsync("./assets/props/trunk.glb"), loader.loadAsync("./assets/props/log.glb")]);
    const lv = (g: THREE.Object3D, bands: number[]) => ["lod0", "lod1", "lod2"].map((l, k) => { const m = firstMesh(g, l); return { geometry: m.geometry, local: local(m), maxDist: bands[k] }; });
    const posts: THREE.Matrix4[] = [], beams: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const g of comp.gates) {
      const tx = Math.cos(-g.yaw), tz = Math.sin(-g.yaw); // along the frame (the wall's tangent)
      for (const sd of [-1, 1]) {
        const x = g.x + tx * sd * g.width / 2, z = g.z + tz * sd * g.width / 2, ps = g.height / 3.2;
        posts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.heightAt(x, z) - 0.25, z), q.setFromAxisAngle(up, rnd() * 6.28), new THREE.Vector3(ps, ps, ps)));
        colliders.push({ x, z, r: 0.28 });
      }
      const len = g.width + 0.9, y = Math.max(terrain.heightAt(g.x + tx * g.width / 2, g.z + tz * g.width / 2), terrain.heightAt(g.x - tx * g.width / 2, g.z - tz * g.width / 2)) - 0.25 + g.height - 0.18;
      beams.push(new THREE.Matrix4().compose(new THREE.Vector3(g.x, y, g.z), q.setFromAxisAngle(up, g.yaw), new THREE.Vector3(len / 3.6, 0.32, 0.32)));
    }
    const trm = firstMesh(tr.scene, "lod0").material as THREE.Material, lgm = firstMesh(lg.scene, "lod0").material as THREE.Material;
    sets.gatePosts = batchFor(trm, "gates").add(lv(tr.scene, [25, 90, 260]), posts, undefined, { geometry: firstMesh(tr.scene, "lod2").geometry, local: local(firstMesh(tr.scene, "lod2")) });
    sets.gateBeams = batchFor(lgm, "gates").add(lv(lg.scene, [25, 90, 260]), beams, undefined, { geometry: firstMesh(lg.scene, "lod2").geometry, local: local(firstMesh(lg.scene, "lod2")) });
  }
  colliders.push(...comp.propColliders);

  // ---- landmarks ----
  const addSingle = (gl: THREE.Object3D, x: number, z: number, yaw: number, scale: number, sink = 0) => {
    const o = gl.clone();
    o.applyMatrix4(place(x, z, yaw, scale, sink));
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = c.receiveShadow = true; c.layers.enable(SHADOW_LAYER); } });
    group.add(o);
    return o;
  };
  // The Acacia itself joins the acacias' batch below (its levels of detail used to draw all three at once).
  const sceneR = (o: THREE.Object3D) => { const b = new THREE.Box3().setFromObject(o); return Math.min(b.max.x - b.min.x, b.max.z - b.min.z) / 2; };
  colliders.push({ x: layout.deepWell[0], z: layout.deepWell[1], r: sceneR(well.scene) * 0.9 });
  addSingle(well.scene, layout.deepWell[0], layout.deepWell[1], faceCentre(layout.deepWell[0], layout.deepWell[1], "hut1") + 180, 1.0, 0.05);
  const sh = layout.props.find((p) => p.kind === "shrine")!;
  addSingle(shrine.scene, sh.pos[0], sh.pos[1], faceCentre(sh.pos[0], sh.pos[1], "hut1"), 1.0, 0.05);
  colliders.push({ x: sh.pos[0], z: sh.pos[1], r: sceneR(shrine.scene) * 0.85 });

  // ---- trees: baobabs from the layout + a few more; acacias along the streets and out on the savanna ----
  const tr = rng(11);
  const okGround = (x: number, z: number, clear = 9) => {
    const h = terrain.heightAt(x, z);
    if (h < terrain.meta.water + 1.2 || h > 26) return false;
    const sl = Math.abs(terrain.heightAt(x + 2, z) - terrain.heightAt(x - 2, z)) + Math.abs(terrain.heightAt(x, z + 2) - terrain.heightAt(x, z - 2));
    if (sl > 1.6) return false;
    for (const b of layout.buildings) if (Math.hypot(x - b.pos[0], z - b.pos[1]) < b.size * 0.7 + clear) return false;
    if (Math.hypot(x - layout.deepWell[0], z - layout.deepWell[1]) < 10 || Math.hypot(x, z) < 14) return false;
    return true;
  };
  const baobabs: THREE.Matrix4[] = layout.props.filter((p) => p.kind === "baobab").map((p) => place(p.pos[0], p.pos[1], tr() * 360, 1.0, 0.7));
  for (let i = 0; baobabs.length < 7 && i < 400; i++) {
    const a = tr() * Math.PI * 2, r = 165 + tr() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (okGround(x, z, 14)) baobabs.push(place(x, z, tr() * 360, 0.75 + tr() * 0.4, 0.6));
  }
  // The great tree at the centre (owner, 16 Dec): "Low poly big old tree" (iGauravRajput, CC BY 4.0), bare, every
  // house's rope tied round its trunk (src/game/route.ts). The acacias are the streets' and the savanna's.
  const acacias: THREE.Matrix4[] = [];
  for (const [dx, dz] of layout.streets.radials as number[][]) {
    const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n;
    for (let d = 80, side = 1; d < 134; d += 38, side = -side) { // a few Meshy acacias by the streets; the owner's trees fill the rest (src/world/dressing.ts)
      const x = ux * d - uz * 6.5 * side, z = uz * d + ux * 6.5 * side;
      if (okGround(x, z, 4)) acacias.push(place(x, z, tr() * 360, 0.42 + tr() * 0.2, 0.2));
    }
  }
  for (let i = 0; acacias.length < 22 && i < 2000; i++) {
    const a = tr() * Math.PI * 2, r = 150 + tr() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 250 || Math.abs(z) > 250) continue;
    if (okGround(x, z, 6)) acacias.push(place(x, z, tr() * 360, 0.45 + tr() * 0.45, 0.2));
  }
  const treeSet = (gl: THREE.Object3D, mats: THREE.Matrix4[]) => {
    const src = ["lod0", "lod1", "lod2"].map((n) => firstMesh(gl, n) ?? firstMesh(gl));
    const trunk = baseRadius(src[0], local(src[0]), 1.2, 0.35);
    mats.forEach((m) => { const c = at(m); colliders.push({ x: c.x, z: c.z, r: Math.max(0.25, trunk * c.s) }); });
    return batchFor(src[0].material as THREE.Material, "tree").add(TREE_LOD.map((maxDist, k) => ({ geometry: src[k].geometry, local: local(src[k]), maxDist })), mats, undefined, { geometry: src[1].geometry, local: local(src[1]) });
  };
  sets.baobab = treeSet(baobab.scene, baobabs);
  sets.acacia = treeSet(acacia.scene, acacias);
  sets.bigtree = treeSet(bigtree.scene, [place(layout.acacia[0], layout.acacia[1], 200, 1.0, 0.15)]);

  for (const b of batches.values()) { b.build(); group.add(b.group); }
  const ps = batches.get(paint)?.styleTex; if (ps) PAINT_STYLE.value = ps;
  const update = (camera: THREE.Camera) => {
    camera.updateMatrixWorld();
    for (const b of batches.values()) b.update(camera.position);
  };
  const stats = () => ({
    houses: layout.buildings.length, acacias: acacias.length, batches: batches.size, baobabs: baobabs.length, ...counts,
    lodTris: Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.drawn])),
    doors: Object.fromEntries(Object.entries(doorInfo).map(([k, d]) => [k, `r ${d.r.toFixed(2)} yaw ${THREE.MathUtils.radToDeg(d.yaw).toFixed(0)} w ${d.width.toFixed(2)} ${d.bottom.toFixed(2)}–${d.top.toFixed(2)}${d.found ? "" : " NOT FOUND"}`])),
  });
  const setRank = (id: string, rank: number) => { const r = rankAt.get(id); r?.batch.setStyle(r.set, r.i, 3, rank / 2); };
  return { group, doors, colliders, home, update, stats, setRank };
}
