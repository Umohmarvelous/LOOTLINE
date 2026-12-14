// The village placed from src/world/layout.json on the terrain collider: houses (instanced levels of detail, doors
// facing the Acacia Tree), the Meshy landmarks (Acacia, baobabs, Deep Well, shrine) and savanna trees. Houses and trees
// draw through LodSets (per-instance culling and distance levels) and cast shadows from fixed-detail casters into the
// cached shadow map (src/world/shadows.ts).
import * as THREE from "three";
import { gltfLoader } from "../render/renderer";
import { makePaintMaterial } from "./paint";
import { LodSet, SHADOW_LAYER } from "./lodset";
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
/** Distance bands (m) for the house and tree levels of detail. */
const HOUSE_LOD = [35, 95, Infinity], TREE_LOD = [40, 120, Infinity];

// Wall paint per house type (linear multipliers on the mud colour).
const WALLS: Record<string, number[][]> = {
  common: [[1, 1, 1], [0.92, 0.84, 0.78], [1.06, 0.98, 0.9], [0.86, 0.74, 0.66], [1.1, 1.04, 0.96]],
  elder: [[1.28, 1.22, 1.12], [1.2, 1.16, 1.08]],
  priest: [[1.35, 1.3, 1.22]],
  opening: [[0.95, 0.88, 0.8]],
  royal: [[1, 1, 1]],
};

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
export interface Village { group: THREE.Group; doors: Door[]; colliders: Collider[]; update(camera: THREE.Camera): void; stats(): Record<string, unknown> }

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
  const [g1, g2, g3, g4, royal, acacia, baobab, well, shrine] = await Promise.all([...huts.map(load), load("royal_house"), load("acacia"), load("baobab"), load("well"), load("shrine")]);
  const hutGltf: Record<string, THREE.Object3D> = { hut1: g1.scene, hut2: g2.scene, hut3: g3.scene, hut4: g4.scene };

  const place = (x: number, z: number, yawDeg: number, scale: number, sink = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.heightAt(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yawDeg)), new THREE.Vector3(scale, scale, scale));
  const faceCentre = (x: number, z: number, model: string) => THREE.MathUtils.radToDeg(Math.atan2(-x, -z)) - DOOR[model];

  // ---- houses ----
  const sets: Record<string, LodSet> = {};
  const counts: Record<string, number> = {};
  const doors: Door[] = [];
  const doorInfo: Record<string, ReturnType<typeof measureDoor>> = {};
  const colliders: Collider[] = [];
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
    const src = royalHouse ? [firstMesh(royal.scene)] : ["lod0", "lod1", "lod2"].map((n) => firstMesh(hutGltf[model], n) ?? firstMesh(hutGltf[model], "lod1"));
    const levels = HOUSE_LOD.map((maxDist, k) => { const m = src[Math.min(k, src.length - 1)]; return { geometry: m.geometry, local: local(m), maxDist }; });
    const colors = bs.map((b) => { const pal = WALLS[b.type] ?? WALLS.common; const c = pal[Math.floor(rnd() * pal.length)]; return new THREE.Color(c[0], c[1], c[2]); });
    const casterSrc = src[Math.min(1, src.length - 1)];
    const set = new LodSet(levels, royalHouse ? src[0].material as THREE.Material : paint, mats, royalHouse ? undefined : colors, { geometry: casterSrc.geometry, local: local(casterSrc) });
    sets[model] = set;
    group.add(set.group);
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
  }

  // ---- landmarks ----
  const addSingle = (gl: THREE.Object3D, x: number, z: number, yaw: number, scale: number, sink = 0) => {
    const o = gl.clone();
    o.applyMatrix4(place(x, z, yaw, scale, sink));
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = c.receiveShadow = true; c.layers.enable(SHADOW_LAYER); } });
    group.add(o);
    return o;
  };
  addSingle(acacia.scene, layout.acacia[0], layout.acacia[1], 200, 1.0, 0.25);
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
  const acacias: THREE.Matrix4[] = [];
  for (const [dx, dz] of layout.streets.radials as number[][]) {
    const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n;
    for (let d = 76, side = 1; d < 134; d += 19, side = -side) {
      const x = ux * d - uz * 6.5 * side, z = uz * d + ux * 6.5 * side;
      if (okGround(x, z, 4)) acacias.push(place(x, z, tr() * 360, 0.42 + tr() * 0.2, 0.2));
    }
  }
  for (let i = 0; acacias.length < 70 && i < 2000; i++) {
    const a = tr() * Math.PI * 2, r = 150 + tr() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 250 || Math.abs(z) > 250) continue;
    if (okGround(x, z, 6)) acacias.push(place(x, z, tr() * 360, 0.45 + tr() * 0.45, 0.2));
  }
  const treeSet = (gl: THREE.Object3D, mats: THREE.Matrix4[]) => {
    const src = ["lod0", "lod1", "lod2"].map((n) => firstMesh(gl, n) ?? firstMesh(gl));
    const trunk = baseRadius(src[0], local(src[0]), 1.2, 0.35);
    mats.forEach((m) => { const c = at(m); colliders.push({ x: c.x, z: c.z, r: Math.max(0.25, trunk * c.s) }); });
    const set = new LodSet(TREE_LOD.map((maxDist, k) => ({ geometry: src[k].geometry, local: local(src[k]), maxDist })), src[0].material as THREE.Material, mats, undefined, { geometry: src[1].geometry, local: local(src[1]) });
    group.add(set.group);
    return set;
  };
  sets.baobab = treeSet(baobab.scene, baobabs);
  sets.acacia = treeSet(acacia.scene, acacias);
  { const src = firstMesh(acacia.scene, "lod0") ?? firstMesh(acacia.scene); colliders.push({ x: layout.acacia[0], z: layout.acacia[1], r: baseRadius(src, local(src), 1.2, 0.35) }); }

  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  const update = (camera: THREE.Camera) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const set of Object.values(sets)) set.update(camera.position, frustum);
  };
  const stats = () => ({
    houses: layout.buildings.length, acacias: acacias.length + 1, baobabs: baobabs.length, ...counts,
    lodTris: Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.drawn])),
    doors: Object.fromEntries(Object.entries(doorInfo).map(([k, d]) => [k, `r ${d.r.toFixed(2)} yaw ${THREE.MathUtils.radToDeg(d.yaw).toFixed(0)} w ${d.width.toFixed(2)} ${d.bottom.toFixed(2)}–${d.top.toFixed(2)}${d.found ? "" : " NOT FOUND"}`])),
  });
  return { group, doors, colliders, update, stats };
}
