// Look-dev village: the game world (src/world/world.ts) in the locked look, with named camera shots for the design
// renders and the X video. URL: ?shot=<name>[&cam=x,y,z,tx,ty,tz,fov,haze][&hires=1][&fly=<name>&dur=<s>]
// [&post=0][&village=0][&grass=0][&motes=0][&fire=1][&royal=<scale>][&look=0|1|2][&title=..&sub=..]
// Without ?capture it runs live with a slow orbit, so `npm run dev` always shows the current world.
import * as THREE from "three";
import { createRenderer, countTriangles } from "../render/renderer";
import { createWorld } from "../world/world";
import { exposeCapture, caption } from "./capture";

type Shot = { pos: [number, number, number]; at: [number, number, number]; fov?: number; haze?: number };
// Camera heights are above the ground under the camera (y) and the target (at[1]). haze scales the look's density.
export const SHOTS: Record<string, Shot> = {
  // The three views of the look options (plan page): the Acacia against the sun, a lit doorway, the village from above.
  look_acacia: { pos: [40, 1.7, 30], at: [-15, 7, -30], fov: 45 },
  look_door: { pos: [-25.9, 1.7, -39], at: [-38, 2.2, -46], fov: 50 },
  look_village: { pos: [150, 40, 150], at: [-40, 0, -60], fov: 40, haze: 0.6 },
  // X video (look pass): a fly from above the village down to the Acacia, and a slow push in on a lit doorway.
  fly_high: { pos: [210, 90, 210], at: [-20, 0, -40], fov: 40, haze: 0.4 },
  door_far: { pos: [-12, 1.8, -31], at: [-38, 2.2, -46], fov: 50 },
  hero: { pos: [30, 1.7, 46], at: [0, 6.5, 0], fov: 60 },
  lane: { pos: [-38, 1.8, 28], at: [-84, 2.5, 66], fov: 60 },
  sunset_over: { pos: [70, 38, 150], at: [-30, 4, -40], fov: 52, haze: 0.8 },
  overview: { pos: [175, 95, 235], at: [-5, 0, -15], fov: 45, haze: 0.5 },
  top: { pos: [0, 520, 0.01], at: [0, 0, 0], fov: 60, haze: 0.15 },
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
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 9000);
  // The 2.88M-triangle "before" surface is a dev-only comparison file (work/ is not shipped).
  const world = await createWorld(renderer, camera, {
    village: p.get("village") !== "0", grass: p.get("grass") !== "0", motes: p.get("motes") !== "0",
    post: p.get("post") !== "0", hires: import.meta.env.DEV && p.get("hires") ? "/work/terrain_hires.glb" : undefined,
    royalScale: Number(p.get("royal") || 1), // dev: try the royal houses bigger (owner's option)
    look: Number(p.get("look") || 0), fire: p.get("fire") === "1",
  });
  renderer.info.autoReset = false;
  const ground = (x: number, z: number) => world.terrain.heightAt(x, z);
  const setShot = (s: Shot) => {
    camera.position.set(s.pos[0], ground(s.pos[0], s.pos[2]) + s.pos[1], s.pos[2]);
    camera.lookAt(s.at[0], ground(s.at[0], s.at[2]) + s.at[1], s.at[2]);
    camera.fov = s.fov ?? 60;
    camera.updateProjectionMatrix();
    world.setHaze(s.haze ?? 1);
  };
  // A fly: lerp between two shots over the clip (used for the X video fly-ins).
  const flyTo = p.get("fly");
  const shotName = p.get("shot") ?? "look_acacia";
  const cam = p.get("cam")?.split(",").map(Number);
  const fromShot: Shot = cam ? { pos: [cam[0], cam[1], cam[2]], at: [cam[3], cam[4], cam[5]], fov: cam[6] || 60, haze: cam[7] || 1 } : SHOTS[shotName] ?? SHOTS.look_acacia;
  const toShot = flyTo ? SHOTS[flyTo] : null;
  const dur = Number(p.get("dur") || 6);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const lerpShot = (a: Shot, b: Shot, t: number): Shot => ({
    pos: a.pos.map((v, i) => v + (b.pos[i] - v) * t) as [number, number, number],
    at: a.at.map((v, i) => v + (b.at[i] - v) * t) as [number, number, number],
    fov: (a.fov ?? 60) + ((b.fov ?? 60) - (a.fov ?? 60)) * t,
    haze: (a.haze ?? 1) + ((b.haze ?? 1) - (a.haze ?? 1)) * t,
  });
  const title = p.get("title");
  if (title) caption(`${title}${p.get("sub") ? `<br><span style="font-weight:400;font-size:18px;opacity:.85">${p.get("sub")}</span>` : ""}`);

  let shadowUpdates = 0;
  const tick = (t: number) => {
    const before = world.shadows.updates;
    world.update(t); // may refresh the cached shadow map (counted apart from the frame below)
    shadowUpdates = world.shadows.updates - before;
    renderer.info.reset();
    world.render(t);
  };
  const frame = (t: number) => {
    if (toShot) setShot(lerpShot(fromShot, toShot, ease(Math.min(1, t / dur))));
    else setShot(fromShot);
    tick(t);
  };
  addEventListener("resize", () => world.setSize(innerWidth, innerHeight));
  exposeCapture({
    frame,
    info: () => ({
      shot: shotName, groundTris: countTriangles(world.terrain.ground), village: world.village?.stats(), dressing: world.dressing?.stats(),
      drawCalls: renderer.info.render.calls, frameTris: renderer.info.render.triangles, shadowUpdatesThisFrame: shadowUpdates,
    }),
  });
  if (!p.has("capture")) {
    // Live: slow orbit round the Acacia so the dev server always shows the current world.
    const t0 = performance.now();
    renderer.setAnimationLoop(() => {
      const t = (performance.now() - t0) / 1000;
      if (p.has("shot") || cam) { frame(t); return; }
      const a = t * 0.04, r = 210;
      camera.position.set(Math.cos(a) * r, 80, Math.sin(a) * r);
      camera.lookAt(0, 0, 0);
      tick(t);
    });
  }
}
