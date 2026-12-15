// Set dressing from the owner's GLB folder (realism pass, 14 Dec): the light trees, bushes and pines
// (tools/import_plants.mjs → one geometry file + one texture atlas, so all plants share ONE alpha-tested material).
// Placement follows West African savanna villages as described in the sources on the plan page: open savanna woodland
// round the village (scattered trees, thicker toward the hills), a shade tree in many compound yards, bushes along field
// edges and at the foot of the hills, a few planted pine groves on the higher ground. Nothing on streets, house pads,
// the river channel or steep rock. Deterministic (seeded), so every run and every capture is the same.
import * as THREE from "three";
import { gltfLoader, ktx2Loader } from "../render/renderer";
import { LodBatch, type BatchSet } from "./lodbatch";
import type { Terrain } from "./terrain";
import type { Collider } from "./village";
import layout from "./layout.json";

export interface Dressing { group: THREE.Group; colliders: Collider[]; update(camera: THREE.Camera): void; stats(): Record<string, number> }

function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/** Distance from (x, z) to the nearest street (ring road and the radial streets of layout.json). */
export function streetDistance(x: number, z: number): number {
  const S = layout.streets;
  let d = Math.abs(Math.hypot(x, z) - S.ring);
  for (const [dx, dz] of S.radials as number[][]) {
    const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n, t = Math.max(0, x * ux + z * uz);
    d = Math.min(d, Math.hypot(x - ux * t, z - uz * t));
  }
  return d;
}

export async function buildDressing(renderer: THREE.WebGLRenderer, terrain: Terrain): Promise<Dressing> {
  const group = new THREE.Group();
  group.name = "dressing";
  const ROCKS = ["boulder", "cracked", "cliff", "stone", "stone2", "stump", "deadtree"] as const;
  const loader = gltfLoader(renderer);
  const [gltf, atlas, ...rockGltf] = await Promise.all([
    loader.loadAsync("./assets/plants/plants.glb"),
    ktx2Loader(renderer).loadAsync("./assets/plants/plants_atlas.ktx2"),
    ...ROCKS.map((n) => loader.loadAsync(`./assets/props/${n}.glb`)),
  ]);
  const rockLod = (k: number, lod: string) => {
    let m: THREE.Mesh | undefined;
    rockGltf[k].scene.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh && (o.name === lod || o.parent?.name === lod)) m = o as THREE.Mesh; });
    if (!m) throw new Error(`${ROCKS[k]}.glb has no ${lod}`);
    m.updateWorldMatrix(true, false);
    return { geometry: m.geometry, local: m.matrixWorld.clone(), material: m.material as THREE.Material };
  };
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.wrapS = atlas.wrapT = THREE.RepeatWrapping; // bark columns repeat up the trunk inside the atlas
  atlas.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 });
  // Leaves (the atlas right of the two bark columns): a little deeper green and some light through them, like the grass.
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <map_fragment>", "#include <map_fragment>\nfloat leaf = step(0.25, vMapUv.x);\ndiffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.68, 0.55), leaf);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.05 * leaf;");
  };
  mat.customProgramCacheKey = () => "plants";
  const geo = (name: string) => {
    let m: THREE.Mesh | undefined;
    gltf.scene.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh && o.name === name) m = o as THREE.Mesh; });
    if (!m) throw new Error(`plants.glb has no ${name}`);
    m.updateWorldMatrix(true, false);
    return { geometry: m.geometry, local: m.matrixWorld.clone() };
  };

  const water = terrain.meta.water, h = terrain.heightAt;
  const R = layout.river;
  const riverDist = (x: number, z: number) => Math.abs(x - (R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander));
  const placed: { x: number; z: number; r: number }[] = [];
  /** Free ground for a plant of footprint r: not water, street, pad, well, steep rock, or another plant. */
  const free = (x: number, z: number, r: number, street = 4) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > 290) return false;
    const y = h(x, z);
    if (y < water + 0.6 || riverDist(x, z) < R.width / 2 + 3) return false;
    const sl = Math.hypot(h(x + 2, z) - h(x - 2, z), h(x, z + 2) - h(x, z - 2)) / 4;
    if (sl > 0.45) return false;
    if (Math.hypot(x, z) < 150 && streetDistance(x, z) < street + r) return false;
    for (const b of layout.buildings) if (Math.hypot(x - b.pos[0], z - b.pos[1]) < b.size * 0.6 + 2 + r) return false;
    if (Math.hypot(x - layout.deepWell[0], z - layout.deepWell[1]) < 8 + r || Math.hypot(x, z) < 16 + r) return false;
    for (const p of layout.props) if (p.kind === "shrine" && Math.hypot(x - p.pos[0], z - p.pos[1]) < 9 + r) return false;
    for (const q of placed) if ((x - q.x) ** 2 + (z - q.z) ** 2 < (r + q.r) ** 2) return false;
    return true;
  };
  const rnd = rng(23);
  const mats: Record<string, THREE.Matrix4[]> = {};
  const colliders: Collider[] = [];
  const put = (kind: string, x: number, z: number, s: number, r: number, trunk = 0, sink = 0.05) => {
    (mats[kind] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, h(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2), new THREE.Vector3(s, s, s)));
    placed.push({ x, z, r });
    if (trunk > 0) colliders.push({ x, z, r: trunk });
  };
  const scatter = (n: number, tries: number, pick: () => [number, number] | null, place: (x: number, z: number) => boolean) => {
    let k = 0;
    for (let i = 0; k < n && i < tries; i++) { const p = pick(); if (p && place(p[0], p[1])) k++; }
    return k;
  };
  const ring = (r0: number, r1: number) => (): [number, number] => { const a = rnd() * Math.PI * 2, r = Math.sqrt(r0 * r0 + rnd() * (r1 * r1 - r0 * r0)); return [Math.cos(a) * r, Math.sin(a) * r]; };
  const tree = () => ["tree1", "tree2", "tree3"][Math.floor(rnd() * 3)];

  // 1. Compound shade trees: about half the compounds have one, 7–10 m from the house, away from the street side.
  for (const b of layout.buildings) {
    if (rnd() > 0.55) continue;
    const away = Math.atan2(b.pos[1], b.pos[0]) + (rnd() - 0.5) * 1.6; // outward from the Acacia = back of the compound
    const d = b.size * 0.6 + 6 + rnd() * 4, x = b.pos[0] + Math.cos(away) * d, z = b.pos[1] + Math.sin(away) * d;
    const s = 0.75 + rnd() * 0.35;
    if (free(x, z, 3 * s)) put(tree(), x, z, s, 3 * s, 0.3 * s);
  }
  // 2. Savanna woodland round the village, thickening toward the hills.
  scatter(70, 3000, ring(125, 270), (x, z) => {
    const r = Math.hypot(x, z);
    if (rnd() > 0.35 + 0.65 * (r - 125) / 145) return false;
    const s = 0.8 + rnd() * 0.5;
    if (!free(x, z, 3.2 * s)) return false;
    put(tree(), x, z, s, 3.2 * s, 0.3 * s);
    return true;
  });
  // 3. A few trees inside the village, between compounds.
  scatter(14, 800, ring(30, 120), (x, z) => { const s = 0.7 + rnd() * 0.3; if (!free(x, z, 3.5 * s, 6)) return false; put(tree(), x, z, s, 3.5 * s, 0.3 * s); return true; });
  // 4. Bushes: field edges, foot of the hills, near the river bank; small ones in the village.
  scatter(150, 6000, ring(40, 280), (x, z) => {
    const big = rnd() < 0.25, kind = big ? "bush3" : rnd() < 0.5 ? "bush1" : "bush2";
    const s = big ? 0.7 + rnd() * 0.5 : 0.9 + rnd() * 0.8, r = (big ? 2.2 : 0.7) * s;
    if (!free(x, z, r, 3)) return false;
    put(kind, x, z, s, r, big ? 0 : 0);
    return true;
  });
  // 5. Pine groves (the owner's pine saplings grown to young trees, 3.5–5.5 m) on the higher ground behind the village.
  const groves = [[205, -60], [-90, 215], [150, 175]];
  for (const [gx, gz] of groves) scatter(7, 200, () => [gx + (rnd() - 0.5) * 34, gz + (rnd() - 0.5) * 34], (x, z) => {
    const s = 3.5 + rnd() * 2, kind = rnd() < 0.5 ? "pine1" : "pine2";
    if (!free(x, z, 0.9 * s / 3, 2)) return false;
    put(kind, x, z, s, 0.9 * s / 3, 0.25, 0.1);
    return true;
  });

  // 6. Rock (the owner's scans). Granite in the West African savanna shows as clustered outcrops: tors of piled boulders
  //    on rises, bare rock faces on the hills, loose boulders and stones on the plain, stones along the river.
  const rock = (kind: string, x: number, z: number, s: number, r: number, sink: number, collide = true, yaw = rnd() * Math.PI * 2) => {
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.25, yaw, (rnd() - 0.5) * 0.25));
    (mats[kind] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, h(x, z) - sink * s, z), tilt, new THREE.Vector3(s, s * (0.8 + rnd() * 0.4), s)));
    placed.push({ x, z, r });
    if (collide) colliders.push({ x, z, r: r * 0.8 });
  };
  // Tors on the village knolls: 4–6 boulders piled round the top.
  for (const k of terrain.meta.knolls ?? []) {
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = rnd() * k.r * 0.35, x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d;
      const big = rnd() < 0.6, s = big ? 1.6 + rnd() * 1.8 : 1.1 + rnd() * 0.7;
      rock(big ? "boulder" : "cracked", x, z, s, (big ? 1.2 : 0.7) * s, big ? 0.15 : 0.35);
    }
  }
  // Rock faces on the hills round the map (the cliff scan, 20 m wide at scale 1), turned to face the village.
  scatter(22, 1500, ring(215, 285), (x, z) => {
    const s = 0.7 + rnd() * 1.3;
    if (Math.abs(x - R.x) < 60) return false; // keep the river gap open
    if (placed.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < (10 * s + q.r) ** 2)) return false;
    rock("cliff", x, z, s, 9 * s, 0.25, true, Math.atan2(-x, -z) + (rnd() - 0.5) * 0.6);
    return true;
  });
  // Loose boulders on the plain (more toward the hills), a few in the village between compounds.
  scatter(46, 3000, ring(60, 270), (x, z) => {
    const big = rnd() < 0.6, s = big ? 0.8 + rnd() * 1.4 : 0.7 + rnd() * 0.9, r = (big ? 1.3 : 0.75) * s;
    if (!free(x, z, r, 3)) return false;
    rock(big ? "boulder" : "cracked", x, z, s, r, big ? 0.1 : 0.4);
    return true;
  });
  // Stones: along the river banks, by the paths, by compound doors (hearth and seat stones).
  scatter(90, 4000, () => { const z = (rnd() - 0.5) * 560, side = rnd() < 0.5 ? -1 : 1; return [R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander + side * (R.width / 2 + 1 + rnd() * 8), z]; }, (x, z) => {
    const s = 5 + rnd() * 9; if (placed.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < (0.4 * s / 6 + q.r) ** 2)) return false;
    rock(rnd() < 0.5 ? "stone" : "stone2", x, z, s, 0.06 * s, 0.2, false); return true;
  });
  scatter(110, 4000, ring(20, 200), (x, z) => {
    const s = 4 + rnd() * 7; if (!free(x, z, 0.06 * s, 0.5)) return false;
    rock(rnd() < 0.5 ? "stone" : "stone2", x, z, s, 0.06 * s, 0.2, false); return true;
  });
  // Stumps (cut for firewood near the village) and a few dead trees out on the savanna.
  scatter(16, 1500, ring(50, 230), (x, z) => { const s = 0.8 + rnd() * 0.5; if (!free(x, z, 0.8 * s, 2)) return false; rock("stump", x, z, s, 0.8 * s, 0.05, true); return true; });
  scatter(6, 1500, ring(150, 260), (x, z) => { const s = 0.22 + rnd() * 0.1; if (!free(x, z, 5 * s, 3)) return false; rock("deadtree", x, z, s, 5 * s, 0.02, false); colliders.push({ x, z, r: 0.6 }); return true; });

  // ---- levels of detail, one draw per material (src/world/lodbatch.ts): every plant shares the atlas material, each
  //      rock scan has its own. Trees and pines cast cached shadows; bushes do not (BRIEF §12: buildings and trees only) ----
  const sets: Record<string, BatchSet> = {};
  const batches = new Map<THREE.Material, LodBatch>();
  const batchFor = (m: THREE.Material, name: string) => { let b = batches.get(m); if (!b) { b = new LodBatch(m, name); batches.set(m, b); } return b; };
  const BANDS: Record<string, number[]> = { tree: [28, 90, Infinity], pine: [25, 320], bush: [20, 150] };
  const ROCK_BANDS: Record<string, number[]> = { boulder: [25, 110, Infinity], cracked: [20, 90, Infinity], cliff: [50, 200, Infinity], stone: [12, 40, 80], stone2: [12, 40, 80], stump: [18, 60, 140], deadtree: [45, 160, Infinity] };
  for (const [kind, list] of Object.entries(mats)) {
    const ri = (ROCKS as readonly string[]).indexOf(kind);
    if (ri >= 0) {
      const lv = ["lod0", "lod1", "lod2"].map((l, k) => ({ ...rockLod(ri, l), maxDist: ROCK_BANDS[kind][k] }));
      const caster = kind === "deadtree" ? rockLod(ri, "lod1") : undefined; // a dead tree is a tree (BRIEF §12)
      sets[kind] = batchFor(lv[0].material, kind).add(lv.map(({ geometry, local, maxDist }) => ({ geometry, local, maxDist })), list, undefined, caster);
      continue;
    }
    const band = BANDS[kind.replace(/\d$/, "")];
    // Trees have a third, far level (tools/lods.mjs, budget pass 15 Dec).
    const levels = (band.length > 2 ? ["lod0", "lod1", "lod2"] : ["lod0", "lod1"]).map((l, k) => ({ ...geo(`${kind}_${l}`), maxDist: band[k] }));
    const caster = kind.startsWith("bush") ? undefined : geo(`${kind}_lod1`);
    sets[kind] = batchFor(mat, "plants").add(levels, list, undefined, caster);
  }
  for (const b of batches.values()) { b.build(); group.add(b.group); }
  return {
    group, colliders,
    update(camera) {
      for (const b of batches.values()) b.update(camera.position);
    },
    stats: () => Object.fromEntries([...Object.entries(mats).map(([k, v]) => [k, v.length]), ["tris", Object.values(sets).reduce((a, s) => a + s.drawn, 0)], ...Object.entries(sets).map(([k, v]) => [`${k}Tris`, v.drawn])]),
  };
}
