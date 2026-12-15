// Gear baked into the body (budget pass, 15 Dec; BRIEF §12 "under 100 draw calls", the owner: "the budget check in all
// renders are non negotiable"): a figure and everything it carries is ONE draw. Each gear piece, first placed on its
// bone as before (a spear in the hand, a mask on the head), becomes geometry in the body's bind space skinned wholly to
// that bone, so the skinning shader carries it exactly as the bone carried it. The gear files' textures go into one
// shared atlas, and per-vertex attributes tell the body's shader to draw gear from it:
//   aGear    x: 0 body, 1 gear (atlas), 2 gear (plain colour)  y: roughness  z: metalness
//   aGearUv  where in the atlas;  aGearCol  the gear's tint;  aGearEm  its own faint glow (linear, premultiplied)
// The merged geometry is made once per figure type and shared by every copy (one buffer, many skeletons).
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { gltfLoader } from "../render/renderer";

const cache: Record<string, Promise<GLTF>> = {};
/** Load a GLB once (shared by every user of the file). */
export const loadGlb = (renderer: THREE.WebGLRenderer, url: string) => (cache[url] ??= gltfLoader(renderer).loadAsync(url));

/** The shared atlas texture, for every material with USE_GEAR (set when the atlas is built). */
export const GEAR_TEX: THREE.IUniform<THREE.Texture | null> = { value: null };

interface Rect { x: number; y: number; w: number; h: number; u0: number; v0: number; tu: number; tv: number }
export interface GearAtlas { size: number; tex: THREE.Texture; rect(img: unknown): Rect | undefined }

const FILES = ["shield", "mask", "spear", "shotel", "axe"];
let atlasP: Promise<GearAtlas> | null = null;

/** The gear files' base-colour maps packed into one 1024² texture (tiled where a file's UVs repeat). */
export function gearAtlas(renderer: THREE.WebGLRenderer): Promise<GearAtlas> {
  return (atlasP ??= (async () => {
    const S = 1024, PAD = 4;
    const items: { img: CanvasImageSource & { width: number; height: number }; u0: number; v0: number; tu: number; tv: number }[] = [];
    for (const f of FILES) {
      const g = await loadGlb(renderer, `./assets/gear/${f}.glb`);
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial;
        if (!m.isMesh || !mat?.map || items.some((it) => it.img === mat.map!.image)) return;
        const uv = m.geometry.getAttribute("uv"), map = mat.map;
        map.updateMatrix();
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
        const v = new THREE.Vector2();
        for (let i = 0; i < uv.count; i++) { v.set(uv.getX(i), uv.getY(i)).applyMatrix3(map.matrix); a = Math.min(a, v.x); b = Math.min(b, v.y); c = Math.max(c, v.x); d = Math.max(d, v.y); }
        const u0 = Math.floor(a + 1e-4), v0 = Math.floor(b + 1e-4);
        items.push({ img: map.image, u0, v0, tu: Math.max(1, Math.ceil(c - 1e-4) - u0), tv: Math.max(1, Math.ceil(d - 1e-4) - v0) });
      });
    }
    // Shelf packing, tallest first.
    const order = [...items].sort((p, q) => q.img.height * q.tv - p.img.height * p.tv);
    const rects = new Map<unknown, Rect>();
    let x = 0, y = 0, rowH = 0;
    for (const it of order) {
      let w = it.img.width * it.tu, h = it.img.height * it.tv;
      const k = Math.min(1, (S / 2) / Math.max(w, h)); // nothing larger than half the atlas
      w = Math.floor(w * k); h = Math.floor(h * k);
      if (x + w + PAD > S) { x = 0; y += rowH + PAD; rowH = 0; }
      rects.set(it.img, { x: x + PAD, y: y + PAD, w: w - PAD * 2, h: h - PAD * 2, u0: it.u0, v0: it.v0, tu: it.tu, tv: it.tv });
      x += w + PAD; rowH = Math.max(rowH, h);
    }
    const cv = document.createElement("canvas");
    cv.width = cv.height = S;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#3a3632"; g.fillRect(0, 0, S, S);
    for (const it of items) {
      const r = rects.get(it.img)!;
      const tw = r.w / it.tu, th = r.h / it.tv;
      // A stretched copy under the tile reaches into the padding, so the mip levels do not bleed in other gear.
      g.drawImage(it.img, r.x - PAD, r.y - PAD, r.w + PAD * 2, r.h + PAD * 2);
      for (let i = 0; i < it.tu; i++) for (let j = 0; j < it.tv; j++) g.drawImage(it.img, r.x + i * tw, r.y + j * th, tw, th);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // glTF convention: v = 0 is the top row, as in the files
    tex.anisotropy = 4;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    GEAR_TEX.value = tex;
    return { size: S, tex, rect: (img: unknown) => rects.get(img) };
  })());
}

/** Where a gear tip (a projectile's start) sits: its bone and its transform in the bone's space. */
export interface Tip { name: string; bone: string; m: THREE.Matrix4 }
export interface Baked { geos: THREE.BufferGeometry[]; tips: Tip[]; tris: number[] }

const boneOf = (o: THREE.Object3D): THREE.Bone | null => { let p = o.parent; while (p && !(p as THREE.Bone).isBone) p = p.parent; return p as THREE.Bone | null; };

/**
 * Bake the gear objects (already parented under bones and placed, in any pose) into the body: one geometry per level of
 * detail, in the same order as `lods`. Levels that share their vertex data share the merged vertex data too. Objects
 * in the gear trees with userData.tip (a name) are returned as tips. The gear objects are left for the caller to drop.
 */
export function bakeGear(root: THREE.Object3D, lods: THREE.SkinnedMesh[], gear: THREE.Object3D[], atlas: GearAtlas, opts: { skip?: (lod: number, mesh: THREE.Mesh) => boolean } = {}): Baked {
  root.updateMatrixWorld(true);
  const tips: Tip[] = [];
  interface Part { mesh: THREE.Mesh; bone: number; M: THREE.Matrix4 }
  const parts: Part[][] = lods.map(() => []);
  const bones = lods[0].skeleton.bones;
  const inv = new THREE.Matrix4();
  for (const obj of gear) {
    const bone = boneOf(obj);
    if (!bone) throw new Error("gear not on a bone");
    const bi = bones.indexOf(bone);
    const toBone = inv.copy(bone.matrixWorld).invert();
    obj.traverse((o) => {
      if (o.userData.tip) tips.push({ name: o.userData.tip, bone: bone.name, m: new THREE.Matrix4().multiplyMatrices(toBone, o.matrixWorld) });
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // Gear with a far level (userData.gearLod 1, hidden) gives the near body its full mesh and the others the far one.
      const gl = m.userData.gearLod as number | undefined;
      if (gl === undefined && !m.visible) return;
      const hasFar = gl !== undefined && obj.getObjectByProperty("name", "lod1") !== undefined;
      const L = new THREE.Matrix4().multiplyMatrices(toBone, m.matrixWorld);
      lods.forEach((lod, k) => {
        if (opts.skip?.(k, m)) return;
        if (hasFar && (k === 0 ? gl === 1 : gl === 0)) return;
        // bind-space vertex = inv(bindMatrix) · (bone's bind world matrix) · L · v
        const M = new THREE.Matrix4().copy(lod.bindMatrix).invert().multiply(new THREE.Matrix4().copy(lod.skeleton.boneInverses[bi]).invert()).multiply(L);
        parts[k].push({ mesh: m, bone: bi, M });
      });
    });
  }
  const shared = new Map<string, { attrs: Record<string, THREE.BufferAttribute>; offs: number[]; n: number }>();
  const ids = new Map<unknown, number>(); // vertex data by identity (glTF levels that share accessors share it)
  const geos: THREE.BufferGeometry[] = [], tris: number[] = [];
  lods.forEach((lod, k) => {
    const src = lod.geometry;
    const pos = src.getAttribute("position");
    // Levels with the same vertex data and the same gear share one merged buffer.
    if (!ids.has(pos)) ids.set(pos, ids.size);
    const key = `${ids.get(pos)}:${lod.bindMatrix.elements.join(",")}:${parts[k].map((p) => p.mesh.uuid).join(",")}`;
    let sh = shared.get(key);
    if (!sh) {
      const nB = pos.count;
      const offs: number[] = [];
      let n = nB;
      for (const p of parts[k]) { offs.push(n); n += p.mesh.geometry.getAttribute("position").count; }
      const attrs: Record<string, THREE.BufferAttribute> = {
        position: new THREE.BufferAttribute(new Float32Array(n * 3), 3),
        normal: new THREE.BufferAttribute(new Float32Array(n * 3), 3),
        skinIndex: new THREE.BufferAttribute(new Uint16Array(n * 4), 4),
        skinWeight: new THREE.BufferAttribute(new Float32Array(n * 4), 4),
        aGear: new THREE.BufferAttribute(new Float32Array(n * 4), 4),
        aGearUv: new THREE.BufferAttribute(new Float32Array(n * 2), 2),
        aGearCol: new THREE.BufferAttribute(new Float32Array(n * 3), 3),
        aGearEm: new THREE.BufferAttribute(new Float32Array(n * 3), 3),
      };
      const sn = src.getAttribute("normal"), si = src.getAttribute("skinIndex"), sw = src.getAttribute("skinWeight");
      for (let i = 0; i < nB; i++) {
        attrs.position.setXYZ(i, pos.getX(i), pos.getY(i), pos.getZ(i));
        attrs.normal.setXYZ(i, sn.getX(i), sn.getY(i), sn.getZ(i));
        attrs.skinIndex.setXYZW(i, si.getX(i), si.getY(i), si.getZ(i), si.getW(i));
        attrs.skinWeight.setXYZW(i, sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i));
      }
      const v = new THREE.Vector3(), nv = new THREE.Vector3(), t = new THREE.Vector2(), nm = new THREE.Matrix3();
      parts[k].forEach((p, j) => {
        const g = p.mesh.geometry, gp = g.getAttribute("position"), gn = g.getAttribute("normal"), guv = g.getAttribute("uv");
        const mat = p.mesh.material as THREE.MeshStandardMaterial;
        const map = mat.map, r = map ? atlas.rect(map.image) : undefined;
        if (map) map.updateMatrix();
        nm.getNormalMatrix(p.M);
        const em = mat.emissive ? mat.emissive.clone().multiplyScalar(mat.emissiveIntensity ?? 1) : new THREE.Color(0);
        const o = offs[j];
        for (let i = 0; i < gp.count; i++) {
          v.fromBufferAttribute(gp, i).applyMatrix4(p.M);
          attrs.position.setXYZ(o + i, v.x, v.y, v.z);
          if (gn) { nv.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); attrs.normal.setXYZ(o + i, nv.x, nv.y, nv.z); }
          attrs.skinIndex.setXYZW(o + i, p.bone, 0, 0, 0);
          attrs.skinWeight.setXYZW(o + i, 1, 0, 0, 0);
          attrs.aGear.setXYZW(o + i, r ? 1 : 2, mat.roughness ?? 0.7, mat.metalness ?? 0, 0);
          if (r && guv && map) {
            t.set(guv.getX(i), guv.getY(i)).applyMatrix3(map.matrix);
            attrs.aGearUv.setXY(o + i, (r.x + (t.x - r.u0) / r.tu * r.w) / atlas.size, (r.y + (t.y - r.v0) / r.tv * r.h) / atlas.size);
          }
          attrs.aGearCol.setXYZ(o + i, mat.color.r, mat.color.g, mat.color.b);
          attrs.aGearEm.setXYZ(o + i, em.r, em.g, em.b);
        }
        if (!gn) console.warn("gear without normals", p.mesh.name);
      });
      sh = { attrs, offs, n };
      shared.set(key, sh);
    }
    // Index: the level's own body triangles, then the gear's.
    const bi = src.index!;
    let count = bi.count;
    for (const p of parts[k]) { const g = p.mesh.geometry; count += g.index ? g.index.count : g.getAttribute("position").count; }
    const idx = new Uint32Array(count);
    for (let i = 0; i < bi.count; i++) idx[i] = bi.getX(i);
    let w = bi.count;
    parts[k].forEach((p, j) => {
      const g = p.mesh.geometry, o = sh!.offs[j];
      if (g.index) for (let i = 0; i < g.index.count; i++) idx[w++] = g.index.getX(i) + o;
      else for (let i = 0; i < g.getAttribute("position").count; i++) idx[w++] = i + o;
    });
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(sh.attrs)) geo.setAttribute(name, a);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    geos.push(geo);
    tris.push(count / 3);
  });
  return { geos, tips, tris };
}

/** Put a baked tip back on a figure (a fresh Object3D under the named bone). */
export function placeTip(bones: Record<string, THREE.Object3D>, tip: Tip): THREE.Object3D {
  const o = new THREE.Object3D();
  o.name = `tip-${tip.name}`;
  tip.m.decompose(o.position, o.quaternion, o.scale);
  bones[tip.bone].add(o);
  return o;
}

// ---- shader glue (inside #ifdef USE_GEAR: only materials drawn on baked geometry turn it on) ----
export const GEAR_VS_PARS = /* glsl */ `
#ifdef USE_GEAR
  attribute vec4 aGear; attribute vec2 aGearUv; attribute vec3 aGearCol; attribute vec3 aGearEm;
  varying vec4 vGear; varying vec2 vGearUv; varying vec3 vGearCol; varying vec3 vGearEm;
#endif`;
export const GEAR_VS = /* glsl */ `
#ifdef USE_GEAR
  vGear = aGear; vGearUv = aGearUv; vGearCol = aGearCol; vGearEm = aGearEm;
#endif`;
export const GEAR_FS_PARS = /* glsl */ `
#ifdef USE_GEAR
  uniform sampler2D uGearAtlas;
  varying vec4 vGear; varying vec2 vGearUv; varying vec3 vGearCol; varying vec3 vGearEm;
  // The gear's painted albedo, with the painted-surface contrast its own material had (src/render/painted.ts, focal).
  vec3 gearAlbedo(){
    if (vGear.x > 1.5) return vGearCol;
    vec3 t = texture2D(uGearAtlas, vGearUv).rgb;
    const vec3 PW = vec3(0.2126, 0.7152, 0.0722);
    float m0 = dot(t, PW), m1 = dot(texture2D(uGearAtlas, vGearUv, 3.5).rgb, PW);
    return t * vGearCol * pow(clamp(m0 / max(m1, 1e-3), 0.3, 1.8), 0.5);
  }
#endif`;

/** Turn the gear branch on for a material drawn on baked geometry. */
export function useGear(m: THREE.Material): void {
  const d = m as THREE.Material & { defines?: Record<string, string> };
  d.defines = { ...(d.defines ?? {}), USE_GEAR: "" };
  m.needsUpdate = true;
}
