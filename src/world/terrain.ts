// The map: one ground mesh (≤30k tris, splat-painted with 5 scan layers + a baked macro normal/AO map),
// the mountain ring, the river ribbon, and the height collider (rasterised from the ground mesh itself).
import * as THREE from "three";
import type { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { gltfLoader, ktx2Loader } from "../render/renderer";

export const LAYERS = ["earth", "savanna", "mud", "rock", "street"] as const;
/** Metres per texture repeat, per layer. */
// Metres per texture repeat by layer (earth, savanna, mud, rock, street). Rock is the owner's cliff scan, projected
// three ways on steep faces at two scales (ROCK_BIG × for the broad pattern) so cliffs keep their cracks.
const TILE = [4.2, 3.4, 2.8, 7.5, 2.9];

export interface TerrainMeta {
  size: number;
  collider: { grid: number; step: number; lo: number; hi: number; file: string };
  water: number;
  macro: string;
  splat: string;
  tris: Record<string, number>;
  /** Low hills in the village ground (tools/lib/heightfield.mjs): centre, radius, height in metres. */
  knolls?: { x: number; z: number; r: number; h: number }[];
}

export interface Terrain {
  group: THREE.Group;
  ground: THREE.Mesh;
  mountains: THREE.Mesh;
  river: THREE.Mesh;
  meta: TerrainMeta;
  heightAt(x: number, z: number): number;
  heightTex: THREE.DataTexture;
  albedo: THREE.CompressedArrayTexture;
  normal: THREE.CompressedArrayTexture;
  groundMaterial: THREE.MeshStandardMaterial;
}

/** Load per-layer KTX2 files and stack them into one compressed array texture (same format and size). */
async function loadArray(loader: KTX2Loader, urls: string[]): Promise<THREE.CompressedArrayTexture> {
  const texs = (await Promise.all(urls.map((u) => loader.loadAsync(u)))) as THREE.CompressedTexture[];
  const t0 = texs[0];
  const mipmaps = t0.mipmaps!.map((m, level) => {
    const parts = texs.map((t) => t.mipmaps![level].data as Uint8Array);
    const data = new Uint8Array(parts.reduce((s, p) => s + p.byteLength, 0));
    let off = 0;
    for (const p of parts) { data.set(p, off); off += p.byteLength; }
    return { data, width: m.width, height: m.height };
  });
  const img = t0.image as { width: number; height: number };
  const arr = new THREE.CompressedArrayTexture(mipmaps as unknown as ImageData[], img.width, img.height, texs.length, t0.format as THREE.CompressedPixelFormat, t0.type);
  arr.colorSpace = t0.colorSpace;
  arr.wrapS = arr.wrapT = THREE.RepeatWrapping;
  arr.minFilter = THREE.LinearMipmapLinearFilter;
  arr.magFilter = THREE.LinearFilter;
  arr.anisotropy = 8;
  arr.generateMipmaps = false;
  arr.needsUpdate = true;
  texs.forEach((t) => t.dispose());
  return arr;
}

const GROUND_PARS = /* glsl */ `
uniform highp sampler2DArray uAlb;
uniform highp sampler2DArray uNrm;
uniform sampler2D uMacro;
uniform sampler2D uSplat;
uniform float uTile[5];
uniform float uMapSize;
uniform vec3 uTint;
varying vec3 vWPos;
varying vec3 vWNrm;
float gRough; vec3 gN; float gAO;
`;

const GROUND_MAP = /* glsl */ `
vec2 mapUv = vWPos.xz / uMapSize + 0.5;
#if defined(MOUNTAIN) || defined(MESH_NORMALS)
  vec3 mN = normalize(vWNrm);
  float mAO = 1.0;
#else
  vec4 mc = texture2D(uMacro, mapUv);
  vec2 mxz = mc.rg * 2.0 - 1.0;
  vec3 mN = normalize(vec3(mxz.x, sqrt(max(0.0, 1.0 - dot(mxz, mxz))), mxz.y));
  float mAO = mc.b;
#endif
#ifdef MOUNTAIN
  float slopeK = 1.0 - clamp(mN.y, 0.0, 1.0);
  // Bare rock on steep faces and high ground; dry savanna on gentle slopes (granite hills of the West African savanna).
  float rk = clamp(smoothstep(0.1, 0.32, slopeK) + smoothstep(45.0, 130.0, vWPos.y), 0.0, 1.0);
  vec4 sp = vec4(1.0 - rk, 0.0, rk, 0.0);
#else
  vec4 sp = texture2D(uSplat, mapUv);
#endif
float w[5];
w[1] = sp.r; w[2] = sp.g; w[3] = sp.b; w[4] = sp.a;
w[0] = max(0.0, 1.0 - sp.r - sp.g - sp.b - sp.a);
float camDist = length(vWPos - cameraPosition);
float farK = smoothstep(16.0, 80.0, camDist);
vec4 A[5]; vec4 Nm[5]; float b[5];
float bmax = 0.0;
w[4] *= 0.8;
vec3 D[5];
// Three-way projection weights for the rock layer (all steep ground; everything on the mountains).
vec3 tw = pow(abs(mN), vec3(5.0)); tw /= (tw.x + tw.y + tw.z);
for (int i = 0; i < 5; i++) {
  b[i] = 0.0; A[i] = vec4(0.0); Nm[i] = vec4(0.5, 0.5, 1.0, 0.5); D[i] = vec3(0.0);
  if (w[i] < 0.004) continue;
  vec2 uv = vec2(vWPos.x, -vWPos.z) / uTile[i];
  vec4 a; vec4 n;
#ifdef MOUNTAIN
  bool tri = true;
  float sc = i == 3 ? 1.0 : 3.0; // far backdrop: the soil layers larger
#else
  bool tri = i == 3;
  float sc = 1.0;
#endif
  if (tri) {
    float s1 = uTile[i] * sc, s2 = s1 * 4.3;
    vec2 ux = vWPos.zy, uy = vec2(vWPos.x, -vWPos.z), uz = vWPos.xy;
    vec4 ax = texture(uAlb, vec3(ux / s1, float(i))), ay = texture(uAlb, vec3(uy / s1, float(i))), az = texture(uAlb, vec3(uz / s1, float(i)));
    vec4 bx = texture(uAlb, vec3(ux / s2 + 0.37, float(i))), by = texture(uAlb, vec3(uy / s2 + 0.37, float(i))), bz = texture(uAlb, vec3(uz / s2 + 0.37, float(i)));
    a = mix(ax * tw.x + ay * tw.y + az * tw.z, bx * tw.x + by * tw.y + bz * tw.z, 0.45);
    vec4 nx = texture(uNrm, vec3(ux / s1, float(i))), ny = texture(uNrm, vec3(uy / s1, float(i))), nz = texture(uNrm, vec3(uz / s1, float(i)));
    vec4 mx2 = texture(uNrm, vec3(ux / s2 + 0.37, float(i))), my2 = texture(uNrm, vec3(uy / s2 + 0.37, float(i))), mz2 = texture(uNrm, vec3(uz / s2 + 0.37, float(i)));
    n = (nx * tw.x + ny * tw.y + nz * tw.z) * 0.6 + (mx2 * tw.x + my2 * tw.y + mz2 * tw.z) * 0.4;
    // Whiteout-style blend of each projection's tangent normal into world space.
    vec2 tX = (nx.rg * 0.6 + mx2.rg * 0.4) * 2.0 - 1.0, tY = (ny.rg * 0.6 + my2.rg * 0.4) * 2.0 - 1.0, tZ = (nz.rg * 0.6 + mz2.rg * 0.4) * 2.0 - 1.0;
    tX.x *= sign(mN.x); tZ.x *= -sign(mN.z);
    D[i] = vec3(0.0, tX.y, tX.x) * tw.x + vec3(tY.x, 0.0, -tY.y) * tw.y + vec3(tZ.x, tZ.y, 0.0) * tw.z;
  } else {
    a = texture(uAlb, vec3(uv, float(i)));
    n = texture(uNrm, vec3(uv, float(i)));
    vec2 t = n.rg * 2.0 - 1.0;
    D[i] = vec3(t.x, 0.0, -t.y);
  }
  if (farK > 0.001 && !tri) {
    vec4 a2 = texture(uAlb, vec3(uv * 0.207 + vec2(0.31, 0.67), float(i)));
    a.rgb = mix(a.rgb, (a.rgb + a2.rgb) * 0.5, farK);
  }
  A[i] = a; Nm[i] = n;
  b[i] = w[i] * (0.3 + n.a);
  bmax = max(bmax, b[i]);
}
float bsum = 0.0;
for (int i = 0; i < 5; i++) { b[i] = max(0.0, b[i] - bmax * 0.5); bsum += b[i]; }
vec4 alb = vec4(0.0); vec4 nrm = vec4(0.0); vec3 dsum = vec3(0.0);
for (int i = 0; i < 5; i++) { float k = b[i] / max(bsum, 1e-4); alb += A[i] * k; nrm += Nm[i] * k; dsum += D[i] * k; }
float blotch = texture(uAlb, vec3(vWPos.xz / 113.0, 1.0)).g;
alb.rgb *= 0.84 + 0.32 * blotch;
#ifndef MOUNTAIN
// Streets (owner, Phase 4: "the walk paths that look like roads should be enhanced"): packed, dusty laterite lighter
// than the yards, a worn darker verge where the road meets the ground, and stones scattered along that verge.
{
  float road = sp.a;
  float centre = smoothstep(0.55, 0.92, road);
  float verge = smoothstep(0.12, 0.4, road) * (1.0 - smoothstep(0.5, 0.8, road));
  float stone = smoothstep(0.62, 0.7, texture(uAlb, vec3(vWPos.xz / 2.3 + 0.13, 3.0)).r) * verge * (1.0 - farK);
  // The street texture is a dark wet clay; packed dry laterite is the lightest ground in a savanna village.
  vec3 dust = vec3(0.5, 0.38, 0.28) * (0.82 + 0.36 * blotch);
  alb.rgb = mix(alb.rgb, mix(dust, alb.rgb * 1.3, 0.3), centre * 0.8);
  alb.rgb *= 1.0 - 0.2 * verge;
  alb.rgb = mix(alb.rgb, vec3(0.42, 0.38, 0.34), stone * 0.75);
}
#endif
diffuseColor.rgb = alb.rgb * 1.12 * mix(1.0, mAO, 0.5) * mix(1.0, nrm.b, 0.22) * uTint;
gRough = mix(0.8, 1.0, alb.a);
#ifdef MOUNTAIN
gN = normalize(mN + dsum * 1.1);
#else
gN = normalize(mN + dsum * 0.9 * (1.0 - farK * 0.6));
#endif
gAO = mAO * mix(1.0, nrm.b, 0.6);
#ifndef MOUNTAIN
gAO = mix(gAO, 1.0, smoothstep(0.55, 0.92, sp.a) * 0.6); // open, trodden ground: little to occlude
#endif
`;

const GROUND_AO = /* glsl */ `
float ambientOcclusion = gAO;
reflectedLight.indirectDiffuse *= ambientOcclusion;
#if defined( USE_ENVMAP ) && defined( STANDARD )
  float dotNVao = saturate( dot( geometryNormal, geometryViewDir ) );
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVao, ambientOcclusion, material.roughness );
#endif
`;

/** Split an indexed mesh into n × n meshes by triangle centre (world x, z), sharing its vertex attributes. */
function chunkGround(m: THREE.Mesh, n: number): THREE.Mesh[] {
  const g = m.geometry, idx = g.index!, pos = g.attributes.position;
  const v = new THREE.Vector3(), w = m.matrixWorld;
  const box = new THREE.Box3();
  for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(w));
  const sx = (box.max.x - box.min.x) / n, sz = (box.max.z - box.min.z) / n;
  const lists: number[][] = Array.from({ length: n * n }, () => []);
  const c = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(w));
    c.multiplyScalar(1 / 3);
    const i = Math.min(n - 1, Math.max(0, Math.floor((c.x - box.min.x) / sx))), j = Math.min(n - 1, Math.max(0, Math.floor((c.z - box.min.z) / sz)));
    lists[j * n + i].push(idx.getX(t), idx.getX(t + 1), idx.getX(t + 2));
  }
  const out: THREE.Mesh[] = [];
  lists.forEach((l, k) => {
    if (!l.length) return;
    const cg = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) cg.setAttribute(name, a);
    cg.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(l) : new Uint16Array(l), 1));
    // Bounds of this chunk's own vertices (three would take every vertex of the shared buffer).
    const b = new THREE.Box3();
    for (const i of l) b.expandByPoint(v.fromBufferAttribute(pos, i));
    cg.boundingBox = b;
    cg.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
    const cm = new THREE.Mesh(cg, m.material);
    cm.name = `ground-${k}`;
    cm.position.copy(m.position); cm.quaternion.copy(m.quaternion); cm.scale.copy(m.scale);
    cm.matrixWorld.copy(m.matrixWorld);
    cm.receiveShadow = m.receiveShadow; cm.castShadow = false;
    out.push(cm);
  });
  return out;
}

/** Look tint on the ground and mountain albedo (linear multiplier), set per look by src/world/sky.ts. */
export const GROUND_TINT = { value: new THREE.Color(1, 1, 1) };

export function makeGroundMaterial(o: { albedo: THREE.Texture; normal: THREE.Texture; macro?: THREE.Texture; splat?: THREE.Texture; mountain?: boolean; meshNormals?: boolean; mapSize: number }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const uniforms = {
    uAlb: { value: o.albedo }, uNrm: { value: o.normal },
    uMacro: { value: o.macro ?? null }, uSplat: { value: o.splat ?? null },
    uTile: { value: TILE }, uMapSize: { value: o.mapSize }, uTint: GROUND_TINT,
  };
  const defines: Record<string, string> = {};
  if (o.mountain) defines.MOUNTAIN = "";
  if (o.meshNormals) defines.MESH_NORMALS = "";
  (mat as unknown as { defines: Record<string, string> }).defines = defines;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${GROUND_PARS}`)
      .replace("#include <map_fragment>", GROUND_MAP)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);")
      .replace("#include <aomap_fragment>", GROUND_AO);
  };
  mat.customProgramCacheKey = () => `ground${o.mountain ? "-m" : ""}${o.meshNormals ? "-n" : ""}`;
  return mat;
}

export async function loadTerrain(renderer: THREE.WebGLRenderer, opts: { base?: string; hires?: string; low?: boolean } = {}): Promise<Terrain> {
  const base = opts.base ?? "./assets/terrain/";
  const meta: TerrainMeta = await (await fetch(base + "terrain.json")).json();
  const C = meta.collider.grid, step = meta.collider.step, half = meta.size / 2;
  const q = new Uint16Array(await (await fetch(base + meta.collider.file)).arrayBuffer());
  const heights = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) heights[i] = meta.collider.lo + (q[i] / 65535) * (meta.collider.hi - meta.collider.lo);
  const heightAt = (x: number, z: number): number => {
    const gx = Math.min(C - 1.0001, Math.max(0, (x + half) / step)), gz = Math.min(C - 1.0001, Math.max(0, (z + half) / step));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, o = j * C + i;
    const a = heights[o] + (heights[o + 1] - heights[o]) * fx, b = heights[o + C] + (heights[o + C + 1] - heights[o + C]) * fx;
    return a + (b - a) * fz;
  };
  const halfData = new Uint16Array(heights.length);
  for (let i = 0; i < heights.length; i++) halfData[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  const heightTex = new THREE.DataTexture(halfData, C, C, THREE.RedFormat, THREE.HalfFloatType);
  heightTex.minFilter = heightTex.magFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;

  const ktx = ktx2Loader(renderer);
  const [gltf, macro, splat, albedo, normal] = await Promise.all([
    gltfLoader(renderer).loadAsync(base + "terrain.glb"),
    ktx.loadAsync(base + meta.macro),
    ktx.loadAsync(base + meta.splat),
    loadArray(ktx, LAYERS.map((n) => `${base}layers/${n}_c.ktx2`)),
    loadArray(ktx, LAYERS.map((n) => `${base}layers/${n}_n.ktx2`)),
  ]);
  for (const t of [macro, splat]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; }

  const byName = (n: string): THREE.Mesh => {
    let m: THREE.Mesh | undefined;
    gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.name === n || o.parent?.name === n)) m = o as THREE.Mesh; });
    if (!m) throw new Error(`terrain.glb has no ${n}`);
    return m;
  };
  const group = new THREE.Group();
  group.name = "terrain";
  // Low: the ground's second index buffer, simplified outside the village only (tools/terrain_low.mjs).
  let ground = opts.low ? (() => { try { return byName("ground_low"); } catch { return byName("ground"); } })() : byName("ground");
  const groundMaterial = makeGroundMaterial({ albedo, normal, macro, splat, mapSize: meta.size });
  ground.material = groundMaterial;
  if (opts.hires) {
    const hi = await gltfLoader(renderer).loadAsync(opts.hires);
    hi.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) ground = o as THREE.Mesh; });
    ground.material = makeGroundMaterial({ albedo, normal, splat, macro, meshNormals: true, mapSize: meta.size });
  }
  const mountains = byName("mountains");
  mountains.material = makeGroundMaterial({ albedo, normal, mountain: true, mapSize: meta.size });
  const river = byName("river");
  for (const m of [mountains, river]) { m.removeFromParent(); m.updateMatrixWorld(); group.add(m); }
  ground.removeFromParent(); ground.updateMatrixWorld();
  ground.receiveShadow = true;
  mountains.receiveShadow = false;
  // The ground in 3 × 3 chunks (budget pass, 15 Dec): one mesh covering the whole map was drawn whole from anywhere;
  // chunks are culled by the view, so a usual view draws about half of it. They share the ground's vertex buffers.
  for (const c of chunkGround(ground, 3)) group.add(c);
  return { group, ground, mountains, river, meta, heightAt, heightTex, albedo, normal, groundMaterial };
}
