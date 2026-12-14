// Dev bake page (not shipped in play): renders the owner's untitled.glb grass clumps (Grass_Basic_A, Grass_Basic_D, with
// their vertex colours) and daisies from the side into a 1024 × 512 card atlas with alpha, for the game's grass cards
// (src/world/grass.ts). Driven by tools/bake_grass_cards.mjs, which saves window.__grassCards (a PNG data URL).
// Cells (512 × 256): [A front, D front; A side, D with daisies].
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export async function start(p: URLSearchParams): Promise<void> {
  const W = 1024, H = 512;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  document.body.appendChild(renderer.domElement);
  const gltf = await new GLTFLoader().loadAsync(p.get("src") ?? "/work/src_assets/untitled.glb");
  const byName = (n: string) => { let m: THREE.Mesh | undefined; gltf.scene.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry && o.name.includes(n)) m = o as THREE.Mesh; }); return m!; };
  // Unlit albedo (the game lights the cards; lit here, back faces go black). The file's vertex colour is a mask (black
  // at the tips), not a colour, so blades are coloured by height: dark green at the root to dry yellow-green tips, with
  // a little variation per blade. Daisies keep their own white.
  const ROOT = new THREE.Color("#2f4416"), MID = new THREE.Color("#5f7a28"), TIP = new THREE.Color("#b3ad5a");
  const paintByHeight = (g: THREE.BufferGeometry) => {
    g.computeBoundingBox();
    const p = g.attributes.position, h = g.boundingBox!.max.y - g.boundingBox!.min.y, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - g.boundingBox!.min.y) / h, r = Math.sin(p.getX(i) * 91.7 + p.getZ(i) * 47.3) * 0.5 + 0.5;
      c.copy(t < 0.45 ? ROOT.clone().lerp(MID, t / 0.45) : MID.clone().lerp(TIP, (t - 0.45) / 0.55)).multiplyScalar(0.85 + 0.3 * r);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  };
  const clump = (n: string) => {
    const s = byName(n); const g = s.geometry.clone(); g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox!.getCenter(c); g.translate(-c.x, -g.boundingBox!.min.y, -c.z);
    const daisy = n.includes("Daisy");
    if (!daisy) paintByHeight(g);
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: daisy ? 0xe8e4d8 : 0xffffff, vertexColors: !daisy, side: THREE.DoubleSide }));
  };
  const A = clump("Grass_Basic_A"), D = clump("Grass_Basic_D"), F = clump("Flower_Daisy");
  // Neutral light: the game lights the cards itself; this only gives the blades their own shading.
  const light = (sc: THREE.Scene) => {
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 1.4); d.position.set(0.3, 1, 0.8); sc.add(d);
  };
  const cells: [THREE.Object3D, number][] = [[A, 0], [D, 0], [A, Math.PI / 2], [D, 0]];
  const target = new THREE.WebGLRenderTarget(512, 256, { colorSpace: THREE.SRGBColorSpace });
  const pixels: Uint8Array[] = [];
  for (let k = 0; k < 4; k++) {
    const sc = new THREE.Scene();
    light(sc);
    const [o, rot] = cells[k];
    const g = new THREE.Group();
    const m = o.clone(); m.rotation.y = rot; g.add(m);
    if (k === 3) for (let i = 0; i < 5; i++) { const f = F.clone(); f.position.set(-0.22 + i * 0.11, 0, (i % 2) * 0.05 - 0.02); f.scale.setScalar(0.55); g.add(f); }
    sc.add(g);
    const box = new THREE.Box3().setFromObject(g), size = new THREE.Vector3(); box.getSize(size);
    const halfW = Math.max(size.x, size.z) / 2 * 1.02, halfH = halfW / 2; // cell is 2:1
    const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH * 2 - 0.0, 0, 0.01, 10);
    cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
    cam.position.y = 0; cam.updateProjectionMatrix();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(sc, cam);
    const buf = new Uint8Array(512 * 256 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 512, 256, buf);
    pixels.push(buf);
  }
  renderer.setRenderTarget(null);
  // Compose into a canvas (render targets read bottom-up: flip rows).
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  pixels.forEach((buf, k) => {
    const ox = (k % 2) * 512, oy = Math.floor(k / 2) * 256;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
      const s = ((255 - y) * 512 + x) * 4, d = ((oy + y) * W + ox + x) * 4;
      // Alpha from coverage; colour un-premultiplied and bled into transparent texels so mips do not darken edges.
      for (let ch = 0; ch < 4; ch++) img.data[d + ch] = buf[s + ch];
    }
  });
  ctx.putImageData(img, 0, 0);
  (window as unknown as { __grassCards: string }).__grassCards = c.toDataURL("image/png");
}
