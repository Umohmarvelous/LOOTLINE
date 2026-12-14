// The walking skeleton (BRIEF §0 "Playable from the start"): PLAY screen over the live village → walk Ajire (placeholder
// figure) round the terrain and village in third person. Ground from the terrain collider; houses, trees, the well and
// the shrine block him; deep water and the mountain rim stop him. Esc pauses.
import * as THREE from "three";
import { createRenderer } from "../render/renderer";
import { createWorld } from "../world/world";
import type { Collider } from "../world/village";
import layout from "../world/layout.json";
import { createAjire } from "./ajire";
import { createInput } from "./input";
import { createMenu } from "./menu";

const WALK = 3.4, RUN = 6.6, ACCEL = 14; // m/s, m/s, 1/s
const ROLL_TIME = 0.5, ROLL_DIST = 4.2, ROLL_COOL = 0.35;
const BODY_R = 0.35; // Ajire's radius against walls and trunks
const RIM = 232; // m from the Acacia: the mountains start at 215 (layout.mountains)
const CAM_DIST = 3.3, CAM_HEIGHT = 1.62, SHOULDER = 0.5, SENS = 0.0022;

type State = "loading" | "menu" | "play" | "paused";

export async function start(p: URLSearchParams): Promise<void> {
  const menu = createMenu();
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 9000);
  const world = await createWorld(renderer, camera, {});
  const { terrain } = world;
  const ground = terrain.heightAt;
  const water = terrain.meta.water;
  const colliders: Collider[] = world.village?.colliders ?? [];

  // ---- Ajire at the door of his hut (A0), facing the Acacia ----
  const ajire = createAjire();
  world.scene.add(ajire.root);
  const hut = layout.buildings.find((b) => b.id === "A0")!;
  const toTree = new THREE.Vector2(-hut.pos[0], -hut.pos[1]).normalize();
  const hutR = colliders.find((c) => Math.hypot(c.x - hut.pos[0], c.z - hut.pos[1]) < 0.5)?.r ?? hut.size / 2;
  const pos = new THREE.Vector3(hut.pos[0] + toTree.x * (hutR + 2.5), 0, hut.pos[1] + toTree.y * (hutR + 2.5));
  pos.y = ground(pos.x, pos.z);
  let facing = Math.atan2(toTree.x, toTree.y);
  let yaw = facing + Math.PI, pitch = 0.18; // camera behind him, looking where he looks
  const vel = new THREE.Vector2();
  let rollT = -1, rollCool = 0;
  const rollDir = new THREE.Vector2();

  let state: State = "menu";
  const input = createInput(renderer.domElement, () => { if (state === "play") pause(); });
  const play = () => { state = "play"; menu.hide(); input.lock(); };
  const pause = () => { state = "paused"; menu.showPause(); };
  menu.onPlay(play);
  addEventListener("keydown", (e) => {
    // Without pointer lock (drag-to-look), Esc still pauses and resumes.
    if (e.code === "Escape" && !input.locked()) { if (state === "play") pause(); else if (state === "paused") play(); }
  });

  // ---- collision: walls and trunks near Ajire (list refreshed every few frames) ----
  let near: Collider[] = [];
  const nearAt = new THREE.Vector2(1e9, 0);
  const refreshNear = () => {
    if (Math.hypot(pos.x - nearAt.x, pos.z - nearAt.y) < 4) return;
    nearAt.set(pos.x, pos.z);
    near = colliders.filter((c) => Math.hypot(c.x - pos.x, c.z - pos.z) < c.r + 16);
  };
  const pushOut = (x: number, z: number, pad = BODY_R) => {
    for (const c of near) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + pad;
      if (d < m && d > 1e-5) { x = c.x + (dx / d) * m; z = c.z + (dz / d) * m; }
    }
    return [x, z];
  };
  // The river channel (same curve as tools/terrain.mjs): only there is low ground water.
  const R = layout.river;
  const inRiver = (x: number, z: number) => Math.abs(x - (R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander)) < R.width / 2 + 2;
  /** Can Ajire stand at (x, z) coming from his current spot? Not in deep water, not up a cliff, not past the rim. */
  const walkable = (x: number, z: number) => {
    if (Math.hypot(x, z) > RIM) return false;
    const h = ground(x, z);
    if (inRiver(x, z) && h < water - 0.55) return false; // wade the shallows, not the channel
    const step = Math.hypot(x - pos.x, z - pos.z);
    return !(h - pos.y > 0.08 && (h - pos.y) / Math.max(step, 1e-3) > 1.1);
  };
  const moveTo = (dx: number, dz: number) => {
    // Try the full step, then slide along each axis.
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      const [x, z] = pushOut(pos.x + mx, pos.z + mz);
      if (walkable(x, z)) { pos.x = x; pos.z = z; return; }
    }
  };

  // ---- camera ----
  const target = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3();
  let camDist = CAM_DIST;
  const placeCamera = (dt: number) => {
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    look.set(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    target.set(pos.x, pos.y + CAM_HEIGHT, pos.z).addScaledVector(right, SHOULDER);
    // Pull the camera in when a wall or trunk is between it and Ajire.
    let d = CAM_DIST;
    for (let s = 0.4; s <= CAM_DIST; s += 0.2) {
      want.copy(target).addScaledVector(look, -s);
      if (near.some((c) => Math.hypot(want.x - c.x, want.z - c.z) < c.r + 0.25 && want.y < ground(c.x, c.z) + 7)) { d = Math.max(0.6, s - 0.3); break; }
    }
    camDist += (d - camDist) * Math.min(1, dt * (d < camDist ? 20 : 4));
    want.copy(target).addScaledVector(look, -camDist);
    want.y = Math.max(want.y, ground(want.x, want.z) + 0.35, water + 0.3);
    camera.position.copy(want);
    camera.lookAt(want.clone().add(look));
  };

  // ---- the frame ----
  const update = (dt: number) => {
    const { dx, dy } = input.takeLook();
    yaw -= dx * SENS;
    pitch = THREE.MathUtils.clamp(pitch + dy * SENS, -0.55, 1.15);
    refreshNear();
    const m = input.move();
    const fwd = new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw)), right = new THREE.Vector2(Math.cos(yaw), -Math.sin(yaw));
    const dir = new THREE.Vector2().addScaledVector(fwd, m.y).addScaledVector(right, m.x);
    rollCool -= dt;
    if (input.takeRoll() && rollT < 0 && rollCool <= 0) {
      rollT = 0;
      rollDir.copy(dir.lengthSq() > 0 ? dir : new THREE.Vector2(Math.sin(facing), Math.cos(facing))).normalize();
      facing = Math.atan2(rollDir.x, rollDir.y);
    }
    let speed: number;
    if (rollT >= 0) {
      rollT += dt / ROLL_TIME;
      const v = ROLL_DIST / ROLL_TIME;
      vel.copy(rollDir).multiplyScalar(v);
      moveTo(vel.x * dt, vel.y * dt);
      speed = v;
      if (rollT >= 1) { rollT = -1; rollCool = ROLL_COOL; vel.multiplyScalar(0.4); }
    } else {
      const top = input.sprint() ? RUN : WALK;
      const goal = dir.clone().multiplyScalar(top);
      vel.lerp(goal, Math.min(1, dt * ACCEL));
      moveTo(vel.x * dt, vel.y * dt);
      speed = vel.length();
      if (dir.lengthSq() > 0) {
        const want = Math.atan2(dir.x, dir.y);
        let d = want - facing;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        facing += d * Math.min(1, dt * 12);
      }
    }
    // Feet on the ground (smoothed a little so the 1 m collider grid does not jitter).
    const h = ground(pos.x, pos.z);
    pos.y += (h - pos.y) * Math.min(1, dt * 20);
    ajire.root.position.copy(pos);
    ajire.root.rotation.y = facing;
    ajire.animate(speed, rollT, dt);
    placeCamera(dt);
  };

  // Menu: a slow drift round the village behind the PLAY screen.
  const menuCamera = (t: number) => {
    const a = 0.7 + t * 0.025, r = 95;
    camera.position.set(Math.cos(a) * r, ground(Math.cos(a) * r, Math.sin(a) * r) + 16, Math.sin(a) * r);
    camera.lookAt(0, 6, 0);
  };

  addEventListener("resize", () => world.setSize(innerWidth, innerHeight));
  renderer.info.autoReset = false; // count the whole frame (scene + post passes)
  let last = performance.now(), fps = 60;
  const t0 = last;
  const fpsEl = p.has("fps") ? menu.fpsCounter() : null;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
    if (fpsEl) fpsEl.textContent = `${fps.toFixed(0)} fps`;
    const t = (now - t0) / 1000;
    if (state === "play") update(dt);
    else if (state === "menu") menuCamera(t);
    world.update(t);
    renderer.info.reset();
    world.render(t);
  });
  state = "menu";
  menu.ready();

  // Test hook (headless checks drive keys and read where Ajire is).
  (window as unknown as { __game: unknown }).__game = {
    play, input, colliders: () => colliders,
    info: () => ({
      state, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2), facing: +facing.toFixed(2), yaw: +yaw.toFixed(2),
      speed: +vel.length().toFixed(2), fps: +fps.toFixed(0), colliders: colliders.length, near: near.length,
      calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
    }),
    teleport(x: number, z: number, f?: number) { pos.set(x, ground(x, z), z); nearAt.set(1e9, 0); if (f !== undefined) { facing = f; yaw = f + Math.PI; } },
    look(dx: number, dy: number) { yaw -= dx * SENS; pitch = THREE.MathUtils.clamp(pitch + dy * SENS, -0.55, 1.15); },
  };
}
