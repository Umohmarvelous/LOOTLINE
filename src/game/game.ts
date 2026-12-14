// The walking skeleton (BRIEF §0 "Playable from the start"): PLAY screen over the live village → move Ajire (placeholder
// figure) round the terrain and village, third or first person, with the old LootLine control scheme rebuilt fresh
// (src/game/controller.ts). Ground from the terrain collider; houses, compound walls, trees, rocks, the well and the
// shrine block him; deep water and the mountain rim stop him. Esc pauses, L switches the look.
import * as THREE from "three";
import { createRenderer } from "../render/renderer";
import { createWorld } from "../world/world";
import type { Collider } from "../world/village";
import layout from "../world/layout.json";
import { createAjire } from "./ajire";
import { createInput } from "./input";
import { createMenu } from "./menu";
import { Controller } from "./controller";

const BODY_R = 0.34; // Ajire's radius against walls and trunks
const RIM = 232; // m from the Acacia: the mountains start at 215 (layout.mountains)
const SENS = 0.0022; // radians per pixel of mouse

type State = "loading" | "menu" | "play" | "paused";

export async function start(p: URLSearchParams): Promise<void> {
  const menu = createMenu();
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 9000);
  const world = await createWorld(renderer, camera, { look: Number(p.get("look") || 0) });
  const { terrain } = world;
  const ground = terrain.heightAt;
  const water = terrain.meta.water;
  const colliders: Collider[] = [...(world.village?.colliders ?? []), ...(world.dressing?.colliders ?? [])];

  // ---- Ajire at the door of his hut (A0), facing the Acacia ----
  const ajire = createAjire();
  world.scene.add(ajire.root);
  const hut = layout.buildings.find((b) => b.id === "A0")!;
  const toTree = new THREE.Vector2(-hut.pos[0], -hut.pos[1]).normalize();
  const hutR = colliders.find((c) => Math.hypot(c.x - hut.pos[0], c.z - hut.pos[1]) < 0.5)?.r ?? hut.size / 2;
  // eslint-disable-next-line prefer-const
  let ctl: Controller;
  const pos = new THREE.Vector3(hut.pos[0] + toTree.x * (hutR + 2.5), 0, hut.pos[1] + toTree.y * (hutR + 2.5));
  pos.y = ground(pos.x, pos.z);

  let state: State = "menu";
  const input = createInput(renderer.domElement, () => { if (state === "play") pause(); });
  const play = () => { state = "play"; menu.hide(); input.lock(); };
  const pause = () => { state = "paused"; menu.showPause(); };
  menu.onPlay(play);
  addEventListener("keydown", (e) => {
    // L: next look (the owner compares the looks in play; plan page "Looks").
    if (e.code === "KeyL" && !e.repeat) { world.setLook(world.looks.indexOf(world.look) + 1); menu.toast(world.look.label); }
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
  ctl = new Controller(ground, moveTo);
  ctl.pos = pos; // the controller moves this vector
  ctl.facing = Math.atan2(toTree.x, toTree.y);
  ctl.yaw = ctl.viewYaw = ctl.facing + Math.PI; // camera behind him, looking where he looks

  // ---- camera: third person pulls in when a wall, trunk or rock is between it and Ajire; first person at the eye ----
  const want = new THREE.Vector3();
  let camDist = 2.5;
  const placeCamera = (dt: number) => {
    const v = ctl.view();
    let d = v.dist;
    for (let s = 0.4; s <= v.dist; s += 0.2) {
      want.copy(v.target).addScaledVector(v.look, -s);
      if (near.some((c) => Math.hypot(want.x - c.x, want.z - c.z) < c.r + 0.25 && want.y < ground(c.x, c.z) + 7)) { d = Math.max(0.6, s - 0.3); break; }
    }
    camDist += (d - camDist) * Math.min(1, dt * (d < camDist ? 20 : 4));
    if (v.dist === 0) camDist = 0;
    want.copy(v.target).addScaledVector(v.look, -camDist);
    want.y = Math.max(want.y, ground(want.x, want.z) + 0.3, water + 0.3);
    camera.position.copy(want);
    camera.lookAt(want.clone().add(v.look));
    if (Math.abs(camera.fov - v.fov) > 0.05) { camera.fov += (v.fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
    ajire.root.visible = !ctl.firstPerson;
  };

  // ---- the frame ----
  let pose = { speed: 0, stance: 0 as 0 | 1 | 2, air: false, slide: -1, back: false };
  const update = (dt: number) => {
    const { dx, dy } = input.takeLook();
    ctl.aim(dx, dy, SENS);
    refreshNear();
    pose = ctl.update(input, dt);
    ajire.root.position.copy(pos);
    ajire.root.rotation.y = ctl.facing;
    ajire.animate(pose, dt);
    placeCamera(dt);
    menu.stamina(ctl.stamina / 4.5);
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
      state, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2), facing: +ctl.facing.toFixed(2), yaw: +ctl.yaw.toFixed(2),
      speed: +pose.speed.toFixed(2), stance: pose.stance, air: pose.air, slide: +pose.slide.toFixed(2), stamina: +ctl.stamina.toFixed(2), firstPerson: ctl.firstPerson,
      fps: +fps.toFixed(0), colliders: colliders.length, near: near.length,
      calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
    }),
    teleport(x: number, z: number, f?: number) { pos.set(x, ground(x, z), z); nearAt.set(1e9, 0); if (f !== undefined) { ctl.facing = f; ctl.yaw = ctl.viewYaw = f + Math.PI; } },
    look(dx: number, dy: number) { ctl.aim(dx, dy, SENS); },
  };
}
