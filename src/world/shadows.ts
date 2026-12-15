// Cached sun shadows (BRIEF §12: one sun; shadows from buildings and trees only). The world is static and the sun does
// not move, so the shadow map is drawn only when its centre snaps to a new spot near the camera (or the sun changes),
// from fixed-detail casters on SHADOW_LAYER. Normal frames draw no shadow pass at all.
import * as THREE from "three";
import { SHADOW_LAYER } from "./lodset";

export function createShadowCache(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight, snap = 32) {
  renderer.shadowMap.autoUpdate = false;
  sun.layers.enable(SHADOW_LAYER);
  // A camera that sees only the casters' layer and whose view holds nothing: rendering with it draws the shadow pass
  // and nothing else (into a 1×1 target).
  const cam = new THREE.OrthographicCamera(-0.01, 0.01, 0.01, -0.01, 0.1, 0.2);
  cam.layers.set(SHADOW_LAYER);
  cam.position.set(0, -1e5, 0);
  cam.lookAt(0, -2e5, 0);
  cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(1, 1);
  const focus = new THREE.Vector3(Infinity, 0, Infinity);
  const dir = new THREE.Vector3();
  let updates = 0;

  function refresh(at: THREE.Vector3, sunDir: THREE.Vector3) {
    focus.copy(at);
    dir.copy(sunDir);
    sun.target.position.copy(at);
    sun.position.copy(at).addScaledVector(sunDir, 600);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
    const prev = renderer.getRenderTarget();
    const bg = scene.background;
    scene.background = null;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    scene.background = bg;
    updates++;
  }

  return {
    /** Call each frame before rendering: refreshes the map when the snapped centre or the sun direction changed. */
    update(centre: THREE.Vector3, sunDir: THREE.Vector3, ground: (x: number, z: number) => number) {
      const x = Math.round(centre.x / snap) * snap, z = Math.round(centre.z / snap) * snap;
      if (x !== focus.x || z !== focus.z || !dir.equals(sunDir)) refresh(new THREE.Vector3(x, ground(x, z), z), sunDir);
    },
    get updates() { return updates; },
    /** Redraw the map on the next update (after the opening film hid the village). */
    invalidate() { focus.set(Infinity, 0, Infinity); },
  };
}
