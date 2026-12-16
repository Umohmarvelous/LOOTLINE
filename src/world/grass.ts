// Savanna grass (BRIEF §11/§12): one InstancedMesh of ≤2,000 clumps that follows the camera. Each clump is six narrow strand
// cards (Phase 4, strandClump below) cut from the owner's own grass (untitled.glb's Grass_Basic_A / _D and daisies, rendered to a card atlas by
// tools/bake_grass_cards.mjs; realism pass, 14 Dec). Density comes from a baked map (dense on the savanna, patchy in the
// village, none on streets). The old painted blade texture remains as a fallback if the atlas is missing.
import * as THREE from "three";
import type { Terrain } from "./terrain";
import { ktx2Loader } from "../render/renderer";

function bladeTexture(): THREE.CanvasTexture {
  const W = 512, H = 256;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  let s = 9;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 78; i++) {
    const x = W * (0.5 + (r() + r() + r() - 1.5) * 0.42), h = H * (0.45 + r() * 0.53), w = 3 + r() * 6;
    const lean = (r() - 0.5) * 90 + (x - W / 2) * 0.25, tipX = x + lean, tipY = H - h;
    const grad = g.createLinearGradient(x, H, tipX, tipY);
    const tone = 0.85 + r() * 0.3;
    const col = (rr: number, gg: number, bb: number) => `rgb(${Math.min(255, rr * tone) | 0},${Math.min(255, gg * tone) | 0},${Math.min(255, bb * tone) | 0})`;
    grad.addColorStop(0, col(70, 52, 22));
    grad.addColorStop(0.35, col(160, 118, 46));
    grad.addColorStop(0.75, col(214, 176, 92));
    grad.addColorStop(1, col(236, 214, 150));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x - w / 2, H);
    g.quadraticCurveTo(x - w / 2 + lean * 0.3, H - h * 0.55, tipX, tipY);
    g.quadraticCurveTo(x + w / 2 + lean * 0.3, H - h * 0.55, x + w / 2, H);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function clumpGeometry(w = 0.62, h = 0.8): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], idx: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, cx = Math.cos(a) * w, cz = Math.sin(a) * w, b = pos.length / 3;
    pos.push(-cx, 0, -cz, cx, 0, cz, cx, h, cz, -cx, h, -cz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let v = 0; v < 4; v++) nrm.push(0, 1, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/**
 * A clump of separate standing strands (owner, Phase 4: "long grasses that are clustered … strands standing separately,
 * not arranged in a star"): six narrow cards, each a thin vertical slice of the owner's upright grass cells, set apart
 * round the clump at random turns with a slight outward lean and uneven heights, so no view (least of all from above)
 * shows the crossed-card star. aSlice: the slice's start across its cell, a per-card pick of cell, the card's height.
 */
function strandClump(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], sl: number[] = [], idx: number[] = [];
  let s = 17;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + r() * 0.9, d = 0.08 + r() * 0.34, cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    const yaw = r() * Math.PI, w = 0.16 + r() * 0.07, h = 1.0 + r() * 0.65, lean = 0.05 + r() * 0.16;
    const tx = Math.cos(yaw) * w, tz = Math.sin(yaw) * w, lx = Math.cos(a) * lean * h, lz = Math.sin(a) * lean * h;
    const b = pos.length / 3;
    pos.push(cx - tx, 0, cz - tz, cx + tx, 0, cz + tz, cx + tx + lx, h, cz + tz + lz, cx - tx + lx, h, cz - tz + lz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    const u0 = r() * 0.8, pick = r(), hh = h;
    for (let v = 0; v < 4; v++) { nrm.push(0, 1, 0); sl.push(u0, pick, hh); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("aSlice", new THREE.Float32BufferAttribute(sl, 3));
  g.setIndex(idx);
  return g;
}

export interface Grass { mesh: THREE.InstancedMesh; place(center: THREE.Vector3): void; fixed(mats: THREE.Matrix4[]): THREE.InstancedMesh; setTime(t: number): void }

export async function createGrass(terrain: Terrain, opts: { count?: number; radius?: number; base?: string; renderer?: THREE.WebGLRenderer } = {}): Promise<Grass> {
  const count = opts.count ?? 2000, radius = opts.radius ?? 60;
  const dens = new Uint8Array(await (await fetch((opts.base ?? "./assets/terrain/") + "grass.bin")).arrayBuffer());
  const D = Math.round(Math.sqrt(dens.length)), size = terrain.meta.size;
  const density = (x: number, z: number) => {
    const i = Math.floor(((x + size / 2) / size) * D), j = Math.floor(((z + size / 2) / size) * D);
    return i < 0 || j < 0 || i >= D || j >= D ? 0 : dens[j * D + i] / 255;
  };
  // The owner's grass as a 2 × 2 card atlas (cells 2:1); the painted blades if it can't load.
  let map: THREE.Texture = bladeTexture(), cards = false;
  if (opts.renderer) {
    try { map = await ktx2Loader(opts.renderer).loadAsync((opts.base ?? "./assets/terrain/") + "grass_cards.ktx2"); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; cards = true; }
    catch (e) { console.warn("grass: card atlas missing, painted blades instead", e); }
  }
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 });
  const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vTint;\nvarying float vH;\nvarying float vSide;\nuniform float uTime;\n#ifdef CARDS\nattribute vec3 aSlice;\n#endif")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        vTint = fract(sin(dot(ip.xz, vec2(12.99, 78.23))) * 43758.55);
        vH = uv.y; vSide = uv.x;
        #ifdef CARDS
          // Each strand card shows a thin slice of an upright cell (0 or 2; the fan-shaped cell 1 is never used), the
          // daisies (cell 3) on one card in about twelve. Only the cell's lower 60 % holds blades. KTX2 is not flipped.
          float pick = fract(aSlice.y + vTint * 3.17);
          float cell = pick < 0.03 ? 3.0 : (pick < 0.52 ? 0.0 : 2.0);
          float u0 = cell == 3.0 ? 0.3 + aSlice.x * 0.3 : 0.06 + aSlice.x * 0.7;
          vMapUv = vec2((u0 + uv.x * 0.2) * 0.5 + mod(cell, 2.0) * 0.5, (1.0 - uv.y * 0.6) * 0.5 + floor(cell / 2.0) * 0.5);
        #endif
        float sway = sin(uTime * 1.5 + ip.x * 0.21 + ip.z * 0.17) * 0.6 + sin(uTime * 2.6 + ip.x * 0.5) * 0.3;
        transformed.x += sway * 0.12 * uv.y * uv.y;
        transformed.z += sway * 0.06 * uv.y * uv.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTint;\nvarying float vH;\nvarying float vSide;")
      .replace("#include <alphatest_fragment>", `
        float vd = length(vViewPosition);
        diffuseColor.a *= 1.0 + smoothstep(8.0, 55.0, vd) * 0.9;
        #ifdef CARDS
          // The slice's cut sides fade out, so no blade ends in a straight vertical edge.
          diffuseColor.a *= smoothstep(0.0, 0.28, vSide) * smoothstep(1.0, 0.72, vSide) * 1.35;
        #endif
        diffuseColor.rgb *= mix(vec3(0.84, 0.88, 0.8), vec3(1.12, 1.02, 0.9), vTint);
        #include <alphatest_fragment>`)
      .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= mix(0.4, 1.0, vH);")
      // Light through the blades (thin leaves transmit a low sun): without it backlit grass reads as black cut-outs.
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.18 + 0.3 * vH);");
  };
  if (cards) (mat as unknown as { defines: Record<string, string> }).defines = { CARDS: "" };
  mat.customProgramCacheKey = () => (cards ? "grass-cards" : "grass");
  const mesh = new THREE.InstancedMesh(cards ? strandClump() : clumpGeometry(), mat, count);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  let lastCx = NaN, lastCz = NaN;
  const place = (center: THREE.Vector3) => {
    // Jittered grid around the centre; cells snap to world space so clumps don't swim as the camera moves.
    const step = Math.sqrt((Math.PI * radius * radius) / count) * 0.92;
    const cx = Math.round(center.x / step), cz = Math.round(center.z / step), n = Math.ceil(radius / step);
    // Re-place only when the centre crosses a cell (speed pass: it used to rebuild every clump every frame, ~8% of it).
    if (cx === lastCx && cz === lastCz) return;
    lastCx = cx; lastCz = cz;
    let k = 0;
    for (let j = -n; j <= n && k < count; j++) for (let i = -n; i <= n && k < count; i++) {
      const gx = cx + i, gz = cz + j;
      const hsh = (a: number) => { const s = Math.sin(gx * 127.1 + gz * 311.7 + a * 74.7) * 43758.5453; return s - Math.floor(s); };
      const x = (gx + hsh(1) - 0.5) * step, z = (gz + hsh(2) - 0.5) * step;
      if ((x - center.x) ** 2 + (z - center.z) ** 2 > radius * radius) continue;
      const d = density(x, z);
      if (d <= hsh(3)) continue;
      const s = (0.65 + hsh(4) * 0.6) * (0.7 + d * 0.5);
      // Long grass in patches: a slow pattern over the ground lifts whole stands to about knee-to-waist height.
      const patch = THREE.MathUtils.smoothstep(Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2.0) * Math.sin(z * 0.09 + Math.sin(x * 0.05) * 2.0), 0.15, 0.7);
      m4.compose(v.set(x, terrain.heightAt(x, z) - 0.03, z), q.setFromAxisAngle(up, hsh(5) * Math.PI * 2), sc.set(s * 1.1, s * (1 + patch * 0.9), s * 1.1));
      mesh.setMatrixAt(k++, m4);
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
  };
  /** Tufts at fixed places (the hut roofs): the same clump and material, one more instanced draw. */
  const fixed = (mats: THREE.Matrix4[]) => {
    const im = new THREE.InstancedMesh(mesh.geometry, mat, Math.max(1, mats.length));
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.count = mats.length; im.castShadow = false; im.receiveShadow = true;
    im.computeBoundingSphere();
    return im;
  };
  return { mesh, place, fixed, setTime: (t) => { uTime.value = t; } };
}
