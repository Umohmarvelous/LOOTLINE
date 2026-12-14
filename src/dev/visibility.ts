// Visibility test for interior stripping: render the model with one flat colour per triangle (its id) from many
// outside viewpoints (rings at eye height close to the walls up to high overhead), and count, per triangle, how many
// views see it. Triangles no view sees are interior-only. Used by tools/slim_huts.mjs.
// URL: ?dev=visibility&model=<url>&scale=<m per model unit>&res=<px>
import * as THREE from "three";
import { gltfLoader } from "../render/renderer";
import { exposeCapture } from "./capture";

export async function start(p: URLSearchParams): Promise<void> {
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(64, 64);
  document.body.appendChild(renderer.domElement);
  const res = Number(p.get("res") || 512);
  const rt = new THREE.WebGLRenderTarget(res, res, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  const gltf = await gltfLoader(renderer).loadAsync(p.get("model")!);
  let src: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; });
  const g0 = (src as unknown as THREE.Mesh).geometry;
  const scale = Number(p.get("scale") || 1);
  const g = g0.index ? g0.toNonIndexed() : g0.clone();
  g.scale(scale, scale, scale);
  const triCount = g.attributes.position.count / 3;
  const col = new Uint8Array(triCount * 9);
  for (let t = 0; t < triCount; t++) {
    const id = t + 1;
    for (let v = 0; v < 3; v++) { col[t * 9 + v * 3] = id & 255; col[t * 9 + v * 3 + 1] = (id >> 8) & 255; col[t * 9 + v * 3 + 2] = (id >> 16) & 255; }
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3, true));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  scene.add(mesh);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const H = bb.max.y - bb.min.y, R = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
  const cam = new THREE.PerspectiveCamera(75, 1, 0.05, 400);
  const views: THREE.Vector3[] = [];
  for (const r of [R + 1.2, R + 3, 2 * R + 4, 4 * R + 6, 9 * R])
    for (const y of [0.35, 1.0, 1.7, 3.0, 0.6 * H, 1.15 * H, 2.2 * H, 4 * H])
      for (let a = 0; a < 28; a++) views.push(new THREE.Vector3(Math.cos((a / 28) * Math.PI * 2 + y) * r, y, Math.sin((a / 28) * Math.PI * 2 + y) * r));
  for (let a = 0; a < 8; a++) views.push(new THREE.Vector3(Math.cos(a) * R * 0.3, 6 * H + 4, Math.sin(a) * R * 0.3));
  const seen = new Uint16Array(triCount), stamp = new Int32Array(triCount).fill(-1);
  const px = new Uint8Array(res * res * 4);
  const frame = () => {
    renderer.setRenderTarget(rt);
    views.forEach((v, vi) => {
      for (const ty of [0.15, 0.45, 0.8]) {
        cam.position.copy(v);
        cam.lookAt(0, bb.min.y + ty * H, 0);
        renderer.render(scene, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, res, res, px);
        for (let i = 0; i < res * res; i++) {
          const id = px[i * 4] | (px[i * 4 + 1] << 8) | (px[i * 4 + 2] << 16);
          if (id && stamp[id - 1] !== vi) { stamp[id - 1] = vi; seen[id - 1]++; }
        }
      }
    });
    renderer.setRenderTarget(null);
  };
  let done = false;
  exposeCapture({
    frame: () => { if (!done) { frame(); done = true; } },
    info: () => {
      let vis = 0; for (const s of seen) if (s) vis++;
      let bin = ""; const b = new Uint8Array(seen.buffer); for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
      return { triCount, visible: vis, views: views.length, seen: btoa(bin) };
    },
  });
}
