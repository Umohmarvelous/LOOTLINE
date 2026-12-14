// Look-dev village: the baked terrain, sky, river and the placed village, with named camera shots for the design
// renders and the X video. URL: ?look=dawn|golden&shot=<name>[&hires=1][&fly=<name>]
// Without ?capture it runs live with a slow orbit, so `npm run dev` always shows the current world.
import * as THREE from "three";
import { createRenderer, countTriangles } from "../render/renderer";
import { createPost } from "../render/post";
import { loadTerrain } from "../world/terrain";
import { createSky, LOOKS, sunDirection } from "../world/sky";
import { makeWaterMaterial } from "../world/water";
import { buildVillage } from "../world/village";
import { createGrass } from "../world/grass";
import { exposeCapture, caption } from "./capture";
import layout from "../world/layout.json";

type Shot = { pos: [number, number, number]; at: [number, number, number]; fov?: number; fog?: number };
// Camera heights are above the ground under the camera (y) and the target (at[1]).
export const SHOTS: Record<string, Shot> = {
  overview: { pos: [175, 95, 235], at: [-5, 0, -15], fov: 45, fog: 0.0007 },
  top: { pos: [0, 520, 0.01], at: [0, 0, 0], fov: 60, fog: 0.0004 },
  spawn: { pos: [64, 1.75, 108], at: [0, 4, 4], fov: 62 },
  acacia: { pos: [19, 2.2, 21], at: [0, 5.5, 0], fov: 60 },
  river: { pos: [-118, 4, 78], at: [-165, -1, 30], fov: 55 },
  well: { pos: [-139, 2.4, 47], at: [-150, 1.2, 38], fov: 55 },
  royal: { pos: [6, 4, -58], at: [0, 6, -112], fov: 55 },
  elder: { pos: [105, 2.4, -42], at: [138, 2.5, -22], fov: 58 },
  market: { pos: [-14, 2.2, 108], at: [10, 2, 40], fov: 60 },
  rim: { pos: [-60, 3, 150], at: [-200, 30, 280], fov: 55 },
  terrain_cmp: { pos: [-235, 75, -150], at: [-140, 20, -260], fov: 50 },
};

export async function start(p: URLSearchParams): Promise<void> {
  const renderer = createRenderer();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 9000);
  const sky = createSky(scene, renderer);
  // The 2.88M-triangle "before" surface is a dev-only comparison file (work/ is not shipped).
  const terrain = await loadTerrain(renderer, { hires: import.meta.env.DEV && p.get("hires") ? "/work/terrain_hires.glb" : undefined });
  scene.add(terrain.group);
  const water = makeWaterMaterial({ heightTex: terrain.heightTex, mapSize: terrain.meta.size, level: terrain.meta.water });
  terrain.river.material = water;
  terrain.river.renderOrder = 2;
  const village = p.get("village") === "0" ? null : await buildVillage(renderer, terrain);
  if (village) scene.add(village.group);
  const grass = p.get("grass") === "0" ? null : await createGrass(terrain);
  if (grass) scene.add(grass.mesh);
  const fwd = new THREE.Vector3();

  const lookName = p.get("look") ?? "golden";
  const look = LOOKS[lookName] ?? LOOKS.golden;
  sky.apply(look, new THREE.Vector3(0, 0, 0));
  const sd = sunDirection(look);
  water.uniforms.uSunDir.value.copy(sd);
  water.uniforms.uSunCol.value.copy(sky.uniforms.uSunCol.value);
  water.uniforms.uSky.value.copy(sky.uniforms.uZenith.value);
  water.uniforms.uHorizon.value.copy(sky.uniforms.uHorizon.value);
  water.uniforms.uLight.value = lookName === "dawn" ? 0.7 : 1.0;

  const post = createPost(renderer, scene, camera);
  renderer.info.autoReset = false;
  const ground = (x: number, z: number) => terrain.heightAt(x, z);
  const setShot = (s: Shot) => {
    camera.position.set(s.pos[0], ground(s.pos[0], s.pos[2]) + s.pos[1], s.pos[2]);
    camera.lookAt(s.at[0], ground(s.at[0], s.at[2]) + s.at[1], s.at[2]);
    camera.fov = s.fov ?? 60;
    camera.updateProjectionMatrix();
    (scene.fog as THREE.FogExp2).density = s.fog ?? look.fogDensity;
  };
  // A fly: lerp between two shots over the clip (used for the X video fly-ins).
  const flyTo = p.get("fly");
  const shotName = p.get("shot") ?? "overview";
  const fromShot = SHOTS[shotName] ?? SHOTS.overview;
  const toShot = flyTo ? SHOTS[flyTo] : null;
  const dur = Number(p.get("dur") || 6);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const lerpShot = (a: Shot, b: Shot, t: number): Shot => ({
    pos: a.pos.map((v, i) => v + (b.pos[i] - v) * t) as [number, number, number],
    at: a.at.map((v, i) => v + (b.at[i] - v) * t) as [number, number, number],
    fov: (a.fov ?? 60) + ((b.fov ?? 60) - (a.fov ?? 60)) * t,
    fog: a.fog !== undefined || b.fog !== undefined ? (a.fog ?? look.fogDensity) + ((b.fog ?? look.fogDensity) - (a.fog ?? look.fogDensity)) * t : undefined,
  });
  const title = p.get("title");
  if (title) caption(`${title}${p.get("sub") ? `<br><span style="font-weight:400;font-size:18px;opacity:.85">${p.get("sub")}</span>` : ""}`);

  const frame = (t: number) => {
    if (toShot) setShot(lerpShot(fromShot, toShot, ease(Math.min(1, t / dur))));
    else setShot(fromShot);
    water.uniforms.uTime.value = t;
    village?.update(camera);
    if (grass) { camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); grass.place(camera.position.clone().addScaledVector(fwd, 40)); grass.setTime(t); }
    renderer.info.reset();
    if (p.get("post") === "0") renderer.render(scene, camera); else post.render(t);
  };
  addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight);
    post.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  exposeCapture({
    frame,
    info: () => ({ look: lookName, shot: shotName, groundTris: countTriangles(terrain.ground), village: village?.stats(), drawCalls: renderer.info.render.calls, frameTris: renderer.info.render.triangles }),
  });
  if (!p.has("capture")) {
    // Live: slow orbit round the Acacia so the dev server always shows the current world.
    const t0 = performance.now();
    renderer.setAnimationLoop(() => {
      const t = (performance.now() - t0) / 1000;
      if (p.has("shot")) { frame(t); return; }
      const a = t * 0.04, r = 210;
      camera.position.set(Math.cos(a) * r, 80, Math.sin(a) * r);
      camera.lookAt(0, 0, 0);
      water.uniforms.uTime.value = t;
      village?.update(camera);
      post.render(t);
    });
  }
  void layout;
}
