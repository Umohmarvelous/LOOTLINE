// The village placed from src/world/layout.json on the terrain collider: houses (instanced, near/far LOD, doors
// facing the Acacia Tree), the Meshy landmarks (Acacia, baobabs, Deep Well, shrine) and savanna trees.
import * as THREE from "three";
import { gltfLoader } from "../render/renderer";
import { makePaintMaterial } from "./paint";
import type { Terrain } from "./terrain";
import layout from "./layout.json";

/** Door direction of each hut model in its own space (degrees from +Z toward +X), measured from renders. */
const DOOR: Record<string, number> = { hut1: 0, hut2: 40, hut3: 0, hut4: 0, stylized_desert_house: 0 };
/** Model footprint in metres at scale 1 (the size the slimming tool baked). */
const FOOT: Record<string, number> = { hut1: 8, hut2: 7, hut3: 7, hut4: 8, stylized_desert_house: 6.75 };
const LOD_DIST = 70;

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
function measureDoor(geo: THREE.BufferGeometry, local: THREE.Matrix4, yawDeg: number) {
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
  const side = [-50, -35, 35, 50].map((o) => hitR(yawDeg + o, 1)).filter((r) => r > 0.8).sort((a, b) => a - b);
  const R = side.length ? side[Math.floor(side.length / 2)] : 3;
  const open = (deg: number, y = 1) => hitR(deg, y) < R - 0.7;
  let c = yawDeg;
  if (!open(c)) for (let o = 1; o <= 20; o++) { if (open(yawDeg + o)) { c = yawDeg + o; break; } if (open(yawDeg - o)) { c = yawDeg - o; break; } }
  let lo = 0, hi = 0;
  while (lo < 40 && open(c - lo - 1)) lo++;
  while (hi < 40 && open(c + hi + 1)) hi++;
  const centre = c + (hi - lo) / 2, half = THREE.MathUtils.degToRad((lo + hi) / 2 + 0.5);
  let top = 1, bottom = 1;
  while (top < 4 && open(centre, top + 0.05)) top += 0.05;
  while (bottom > 0.02 && open(centre, bottom - 0.05)) bottom -= 0.05;
  const rad = THREE.MathUtils.degToRad(centre);
  // Radius at the door itself (the frame can stand proud of the wall).
  const rd = Math.max(...[-1, 1].map((s) => hitR(centre + s * ((lo + hi) / 2 + 2), 1)).filter((r) => r > 0.8), R * 0.9);
  return { r: rd, yaw: rad, width: 2 * R * Math.sin(half), top, bottom, found: open(centre) };
}

export interface Village { group: THREE.Group; doors: Door[]; update(camera: THREE.Camera): void; stats(): Record<string, unknown> }

export async function buildVillage(renderer: THREE.WebGLRenderer, terrain: Terrain): Promise<Village> {
  const loader = gltfLoader(renderer);
  const group = new THREE.Group();
  group.name = "village";
  const paint = makePaintMaterial(terrain.albedo);
  const load = (n: string) => loader.loadAsync(`./assets/models/${n}.glb`);
  const firstMesh = (s: THREE.Object3D, name?: string): THREE.Mesh => {
    let m: THREE.Mesh | undefined;
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh && !m && (!name || o.name.includes(name) || o.parent?.name.includes(name))) m = o as THREE.Mesh; });
    return m!;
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
  const lods: { near: THREE.InstancedMesh; far: THREE.InstancedMesh; pos: THREE.Vector3[]; mats: THREE.Matrix4[] }[] = [];
  const counts: Record<string, number> = {};
  const doors: Door[] = [];
  const doorInfo: Record<string, ReturnType<typeof measureDoor>> = {};
  const rnd = rng(7);
  for (const model of [...huts, "stylized_desert_house"]) {
    const bs = layout.buildings.filter((b) => b.model === model);
    if (!bs.length) continue;
    counts[model] = bs.length;
    const mats = bs.map((b) => {
      const s = model === "stylized_desert_house" ? Math.min(b.size / FOOT[model], 1.45) : b.size / FOOT[model];
      return place(b.pos[0], b.pos[1], faceCentre(b.pos[0], b.pos[1], model), s, 0.05).multiply(new THREE.Matrix4());
    });
    let nearSrc: THREE.Mesh, farSrc: THREE.Mesh;
    if (model === "stylized_desert_house") { nearSrc = farSrc = firstMesh(royal.scene); }
    else { nearSrc = firstMesh(hutGltf[model], "lod0"); farSrc = firstMesh(hutGltf[model], "lod1"); }
    const mk = (src: THREE.Mesh, n: number) => {
      const im = new THREE.InstancedMesh(src.geometry, model === "stylized_desert_house" ? src.material : paint, n);
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      im.userData.local = local(src);
      return im;
    };
    const near = mk(nearSrc, bs.length), far = mk(farSrc, bs.length);
    bs.forEach((b, i) => {
      const pal = WALLS[b.type] ?? WALLS.common;
      const c = pal[Math.floor(rnd() * pal.length)];
      const col = new THREE.Color(c[0], c[1], c[2]);
      near.setColorAt(i, col); far.setColorAt(i, col);
    });
    const d = measureDoor(nearSrc.geometry, near.userData.local, DOOR[model]);
    if (!d.found) console.warn(`village: no doorway found on ${model}`);
    doorInfo[model] = d;
    mats.forEach((m) => {
      const out = new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw));
      const pos = new THREE.Vector3().copy(out).multiplyScalar(d.r).setY((d.top + d.bottom) / 2).applyMatrix4(m);
      const normal = out.transformDirection(m);
      const s = new THREE.Vector3().setFromMatrixScale(m).x;
      doors.push({ pos, normal, width: d.width * s, height: (d.top - d.bottom) * s, bottom: d.bottom * s });
    });
    group.add(near, far);
    lods.push({ near, far, mats, pos: mats.map((m) => new THREE.Vector3().setFromMatrixPosition(m)) });
  }

  // ---- landmarks ----
  const addSingle = (gl: THREE.Object3D, x: number, z: number, yaw: number, scale: number, sink = 0) => {
    const o = gl.clone();
    o.applyMatrix4(place(x, z, yaw, scale, sink));
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = c.receiveShadow = true; } });
    group.add(o);
    return o;
  };
  addSingle(acacia.scene, layout.acacia[0], layout.acacia[1], 200, 1.0, 0.25);
  addSingle(well.scene, layout.deepWell[0], layout.deepWell[1], faceCentre(layout.deepWell[0], layout.deepWell[1], "hut1") + 180, 1.0, 0.05);
  const sh = layout.props.find((p) => p.kind === "shrine")!;
  addSingle(shrine.scene, sh.pos[0], sh.pos[1], faceCentre(sh.pos[0], sh.pos[1], "hut1"), 1.0, 0.05);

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
  const instanced = (src: THREE.Object3D, mats: THREE.Matrix4[]) => {
    const m = firstMesh(src);
    const loc = local(m);
    const im = new THREE.InstancedMesh(m.geometry, m.material, mats.length);
    mats.forEach((mt, i) => im.setMatrixAt(i, mt.clone().multiply(loc)));
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
    return im;
  };
  instanced(baobab.scene, baobabs);
  instanced(acacia.scene, acacias);

  // Near/far LOD per house instance (23 houses: a per-frame loop is cheap).
  const update = (camera: THREE.Camera) => {
    const cp = camera.position;
    for (const L of lods) {
      let n = 0, f = 0;
      L.pos.forEach((p, i) => {
        const m = L.mats[i].clone().multiply(L.near.userData.local);
        const mf = L.mats[i].clone().multiply(L.far.userData.local);
        if (p.distanceTo(cp) < LOD_DIST) L.near.setMatrixAt(n++, m); else L.far.setMatrixAt(f++, mf);
      });
      L.near.count = n; L.far.count = f;
      L.near.instanceMatrix.needsUpdate = L.far.instanceMatrix.needsUpdate = true;
    }
  };
  const stats = () => ({
    houses: layout.buildings.length, acacias: acacias.length + 1, baobabs: baobabs.length, ...counts,
    doors: Object.fromEntries(Object.entries(doorInfo).map(([k, d]) => [k, `r ${d.r.toFixed(2)} yaw ${THREE.MathUtils.radToDeg(d.yaw).toFixed(0)} w ${d.width.toFixed(2)} ${d.bottom.toFixed(2)}–${d.top.toFixed(2)}${d.found ? "" : " NOT FOUND"}`])),
  });
  return { group, doors, update, stats };
}
