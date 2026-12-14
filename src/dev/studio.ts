// Studio view: one model under neutral light beside a 1 m cube, turning. Used to check imports and to film Meshy steps.
// URL: ?dev=studio&model=<url>&h=<target height m>&wire=0|1|2&title=..&sub=..&spin=<deg per s>&elev=<deg>
import * as THREE from "three";
import { createRenderer, gltfLoader, countTriangles } from "../render/renderer";
import { exposeCapture, caption } from "./capture";

export async function start(p: URLSearchParams): Promise<void> {
  const renderer = createRenderer();
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8d8a86);

  // Neutral studio light: key, fill, rim and a soft sky/ground fill.
  scene.add(new THREE.HemisphereLight(0xf2f0ec, 0x5a5550, 1.1));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.6);
  key.position.set(-6, 10, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xe6eeff, 0.7);
  fill.position.set(8, 4, 4);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2);
  rim.position.set(2, 6, -10);
  scene.add(fill, rim);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShadowMaterial({ opacity: 0.32 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 1 m reference cube.
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.8 }));
  cube.castShadow = cube.receiveShadow = true;
  const showCube = p.get("cube") !== "0";
  if (showCube) scene.add(cube);

  const url = p.get("model")!;
  const gltf = await gltfLoader(renderer).loadAsync(url);
  const model = gltf.scene;
  const tris = countTriangles(model);
  // Scale to the asked height (metres) and stand it on the floor.
  let box = new THREE.Box3().setFromObject(model);
  const targetH = Number(p.get("h") || 0);
  if (targetH > 0) model.scale.multiplyScalar(targetH / (box.max.y - box.min.y));
  box = new THREE.Box3().setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.x -= c.x;
  model.position.z -= c.z;
  model.position.y -= box.min.y;
  const pivot = new THREE.Group();
  pivot.add(model);
  scene.add(pivot);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.castShadow = m.receiveShadow = true; }
  });

  // Optional wireframe: 1 = over the shaded model, 2 = wire only on clay.
  const wire = Number(p.get("wire") || 0);
  if (wire) {
    const meshes: THREE.Mesh[] = [];
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    meshes.forEach((m) => {
      if (wire === 2) m.material = new THREE.MeshStandardMaterial({ color: 0xbdb7ad, roughness: 0.9, side: THREE.DoubleSide });
      const w = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x1b1712, wireframe: true, transparent: true, opacity: wire === 2 ? 0.55 : 0.35 }));
      m.add(w);
    });
  }

  box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());

  // Optional cut-away: clip everything above clip × height (shows interiors).
  const clip = Number(p.get("clip") || 0);
  if (clip > 0) {
    renderer.localClippingEnabled = true;
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), box.min.y + clip * size.y);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) { mat.clippingPlanes = [plane]; mat.side = THREE.DoubleSide; }
    });
  }
  const radius = Math.max(size.x, size.z) * 0.5;
  if (showCube) cube.position.set(radius + 1.2, 0.5, radius * 0.35);
  floor.scale.setScalar(Math.max(radius, size.y) * 2.6);
  key.shadow.camera.left = key.shadow.camera.bottom = -radius * 2.5;
  key.shadow.camera.right = key.shadow.camera.top = radius * 2.5;
  key.shadow.camera.far = 60 + size.y * 4;
  key.shadow.camera.updateProjectionMatrix();

  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 500);
  const elev = THREE.MathUtils.degToRad(Number(p.get("elev") || 14));
  const fitH = Math.max(size.y, radius * 1.25) * 1.15;
  const dist = fitH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + radius;
  const look = new THREE.Vector3(showCube ? 0.5 : 0, size.y * 0.48, 0);
  camera.position.set(0, look.y + Math.sin(elev) * dist, Math.cos(elev) * dist);
  camera.lookAt(look);

  const spin = Number(p.get("spin") || 40);
  const title = p.get("title");
  const sub = p.get("sub");
  if (title) caption(`${title}${sub ? `<br><span style="font-weight:400;font-size:18px;opacity:.85">${sub}</span>` : ""}`);

  const frame = (t: number) => {
    pivot.rotation.y = THREE.MathUtils.degToRad(Number(p.get("yaw") || 0) + spin * t);
    renderer.render(scene, camera);
  };
  addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  exposeCapture({ frame, info: () => ({ tris, size: size.toArray().map((v) => +v.toFixed(3)) }) });
  if (!p.has("capture")) renderer.setAnimationLoop((ms) => frame(ms / 1000));
}
