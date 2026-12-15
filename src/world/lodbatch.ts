// Levels of detail in ONE draw per material (budget pass, 15 Dec; BRIEF §12 "under 100 draw calls"; the owner: "the
// budget check in all renders are non negotiable"). A LodBatch holds every placed copy of every model that shares a
// material in one THREE.BatchedMesh: each level of each model is a geometry in the batch, each copy an instance whose
// geometry is switched by its distance (written only when it changes), and three's per-instance frustum culling with
// multi-draw makes the whole set one draw call. Copies past the last finite band are hidden. Casters: a second batch
// at one fixed level on SHADOW_LAYER, drawn only when the cached shadow map is refreshed (src/world/shadows.ts).
import * as THREE from "three";
import { SHADOW_LAYER } from "./lodset";

export interface BatchLevel { geometry: THREE.BufferGeometry; local: THREE.Matrix4; maxDist: number }
/**
 * Every finite band is multiplied by this (the quality tier: Low draws its finer levels closer and drops small clutter
 * sooner; src/game/game.ts). Bands that never end (houses, trees, cliffs) stay: the skyline is the same on every tier.
 */
export const LOD = { scale: 1, minLevel: 0 }; // minLevel: models with three or more levels never draw finer than this
export interface BatchCaster { geometry: THREE.BufferGeometry; local: THREE.Matrix4 }

/** What a caller keeps of one model's copies: triangles drawn at the last update (before frustum culling). */
export class BatchSet { drawn = 0; }

interface Entry {
  levels: BatchLevel[]; mats: THREE.Matrix4[]; colors?: THREE.Color[]; caster?: BatchCaster; set: BatchSet; styles?: number[][];
  geo: number[]; tris: number[]; inst: number[]; cur: Int8Array; cx: Float32Array; cz: Float32Array; cy: Float32Array; r: Float32Array;
}

const KEEP: Record<string, number> = { position: 3, normal: 3, uv: 2, _paint: 4 };

/** A plain-float, indexed copy of a geometry moved by m, with exactly the named attributes (missing ones zero). */
export function conform(src: THREE.BufferGeometry, m: THREE.Matrix4, names: string[]): THREE.BufferGeometry {
  const n = src.attributes.position.count;
  const g = new THREE.BufferGeometry();
  for (const name of names) {
    const size = KEEP[name], a = src.getAttribute(name), out = new Float32Array(n * size);
    if (a) for (let i = 0; i < n; i++) {
      out[i * size] = a.getX(i);
      if (size > 1) out[i * size + 1] = a.getY(i);
      if (size > 2) out[i * size + 2] = a.getZ(i);
      if (size > 3) out[i * size + 3] = a.getW(i);
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  (g.attributes.position as THREE.BufferAttribute).applyMatrix4(m);
  if (src.getAttribute("normal")) {
    const nm = g.attributes.normal as THREE.BufferAttribute;
    nm.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(m));
    nm.normalized = false;
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(nm, i).normalize(); nm.setXYZ(i, v.x, v.y, v.z); }
  } else if (names.includes("normal")) g.computeVertexNormals();
  const idx = new Uint32Array(src.index ? src.index.count : n);
  if (src.index) for (let i = 0; i < idx.length; i++) idx[i] = src.index.getX(i); else for (let i = 0; i < n; i++) idx[i] = i;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export class LodBatch {
  readonly group = new THREE.Group();
  mesh: THREE.BatchedMesh | null = null;
  caster: THREE.BatchedMesh | null = null;
  /** Per-copy style (four 0..1 values) when any model gave styles: a 64-wide RGBA texture indexed by the copy's id. */
  styleTex: THREE.DataTexture | null = null;
  private entries: Entry[] = [];
  drawn = 0;

  constructor(private material: THREE.Material, name: string) { this.group.name = name; }

  /** Add one model's levels and its copies (world matrices, optional per-copy colours, an optional shadow caster). */
  /** Change one channel (0..3) of copy i's style (after build): e.g. a house's rank when the Daily Seed swaps it. */
  setStyle(set: BatchSet, i: number, c: number, v: number) {
    const e = this.entries.find((q) => q.set === set), t = this.styleTex;
    if (!e || !t || e.inst[i] === undefined) return;
    const d = t.image.data as Uint8Array, k = e.inst[i] * 4 + c, nv = Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
    if (d[k] !== nv) { d[k] = nv; t.needsUpdate = true; }
  }
  add(levels: BatchLevel[], mats: THREE.Matrix4[], colors?: THREE.Color[], caster?: BatchCaster, styles?: number[][]): BatchSet {
    const set = new BatchSet();
    const n = mats.length;
    this.entries.push({ levels, mats, colors, caster, set, styles, geo: [], tris: [], inst: [], cur: new Int8Array(n).fill(-2),
      cx: new Float32Array(n), cy: new Float32Array(n), cz: new Float32Array(n), r: new Float32Array(n) });
    return set;
  }

  /** Make the batches (call once, after every add). */
  build(): void {
    if (!this.entries.length) return;
    const names = Object.keys(KEEP).filter((k) => this.entries.some((e) => e.levels.some((L) => L.geometry.getAttribute(k)) || (e.caster && e.caster.geometry.getAttribute(k))));
    if (!names.includes("normal")) names.push("normal");
    const main: THREE.BufferGeometry[][] = [], cast: (THREE.BufferGeometry | null)[] = [];
    let mv = 0, mi = 0, mn = 0, cv = 0, ci = 0, cn = 0;
    for (const e of this.entries) {
      const gs = e.levels.map((L) => conform(L.geometry, L.local, names));
      main.push(gs);
      for (const g of gs) { mv += g.attributes.position.count; mi += g.index!.count; }
      mn += e.mats.length;
      const c = e.caster ? conform(e.caster.geometry, e.caster.local, names) : null;
      cast.push(c);
      if (c) { cv += c.attributes.position.count; ci += c.index!.count; cn += e.mats.length; }
    }
    const bm = new THREE.BatchedMesh(mn, mv, mi, this.material);
    bm.frustumCulled = false; // culled per instance
    bm.perObjectFrustumCulled = true;
    bm.castShadow = false;
    bm.receiveShadow = true;
    bm.name = `${this.group.name}-batch`;
    const sphere = new THREE.Sphere();
    this.entries.forEach((e, k) => {
      e.geo = main[k].map((g) => bm.addGeometry(g));
      e.tris = main[k].map((g) => g.index!.count / 3);
      const s0 = main[k][0].boundingSphere!;
      e.mats.forEach((m, i) => {
        const id = bm.addInstance(e.geo[e.levels.length - 1]);
        bm.setMatrixAt(id, m);
        bm.setVisibleAt(id, false);
        if (e.colors) bm.setColorAt(id, e.colors[i]);
        e.inst.push(id);
        sphere.copy(s0).applyMatrix4(m);
        e.cx[i] = sphere.center.x; e.cy[i] = sphere.center.y; e.cz[i] = sphere.center.z; e.r[i] = sphere.radius;
      });
      main[k].forEach((g) => g.dispose());
    });
    // Copies without colours stay white when any copy in the batch has one (BatchedMesh fills its colour texture white).
    if (this.entries.some((e) => e.styles)) {
      const W = 64, H = Math.max(1, Math.ceil(mn / W)), data = new Uint8Array(W * H * 4);
      for (const e of this.entries) e.styles?.forEach((st, i) => { for (let c = 0; c < 4; c++) data[e.inst[i] * 4 + c] = Math.round(THREE.MathUtils.clamp(st[c] ?? 0, 0, 1) * 255); });
      const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
      t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
      this.styleTex = t;
    }
    this.mesh = bm;
    this.group.add(bm);
    if (cn > 0) {
      const cb = new THREE.BatchedMesh(cn, cv, ci, this.material);
      cb.frustumCulled = false;
      cb.castShadow = true;
      cb.receiveShadow = false;
      cb.layers.set(SHADOW_LAYER);
      cb.name = `${this.group.name}-casters`;
      this.entries.forEach((e, k) => {
        const c = cast[k];
        if (!c) return;
        const gid = cb.addGeometry(c);
        e.mats.forEach((m, i) => { const id = cb.addInstance(gid); cb.setMatrixAt(id, m); if (e.colors) cb.setColorAt(id, e.colors[i]); });
        c.dispose();
      });
      this.caster = cb;
      this.group.add(cb);
    }
  }

  /** Pick each copy's level by its distance from the camera; write only the copies whose level changed. */
  update(cameraPos: THREE.Vector3): void {
    const bm = this.mesh;
    if (!bm) return;
    this.drawn = 0;
    for (const e of this.entries) {
      const L = e.levels, nL = L.length;
      let tris = 0;
      for (let i = 0; i < e.inst.length; i++) {
        const dx = e.cx[i] - cameraPos.x, dy = e.cy[i] - cameraPos.y, dz = e.cz[i] - cameraPos.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - e.r[i] * 0.5;
        let k = -1;
        for (let j = 0; j < nL; j++) if (d < L[j].maxDist * LOD.scale) { k = j; break; }
        if (k >= 0 && k < LOD.minLevel && nL >= 3) k = LOD.minLevel;
        const prev = e.cur[i];
        if (k !== prev) {
          const id = e.inst[i];
          if (k < 0) bm.setVisibleAt(id, false);
          else {
            if (prev < 0) bm.setVisibleAt(id, true);
            bm.setGeometryIdAt(id, e.geo[k]);
          }
          e.cur[i] = k;
        }
        if (k >= 0) tris += e.tris[k];
      }
      e.set.drawn = tris;
      this.drawn += tris;
    }
  }
}
