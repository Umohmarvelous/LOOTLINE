// Dev view ?dev=mythic: the five mythic guards for the plan page (owner, 15 Dec: "provide images for this build").
// A line-up in the sunset, a close-up of each, and each one's Mythic Burst, all rendered in the engine with the game's
// own code (src/game/guards.ts, src/fx/mythic.ts). Driven by tools or by hand: ?dev=mythic&view=lineup|close|burst&k=…
// Add &step to drive frames from a script (window.__cap.frame).
import * as THREE from "three";
import { createRenderer } from "../render/renderer";
import { createWorld } from "../world/world";
import { sunDirection } from "../world/sky";
import layout from "../world/layout.json";
import { exposeCapture, caption } from "./capture";
import { createNav } from "../game/nav";
import { createGuards, GUARDS } from "../game/guards";
import { createMythicFx, MYTHIC, KINDS } from "../fx/mythic";
import type { GuardKind } from "../fx/figures";

export async function start(p: URLSearchParams): Promise<void> {
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 9000);
  const world = await createWorld(renderer, camera, { look: 0 });
  const H = world.terrain.heightAt;
  const nav = createNav(H, [...(world.village?.colliders ?? []), ...(world.dressing?.colliders ?? [])]);
  const fx = createMythicFx(world.scene);
  const guards = await createGuards(renderer, world.scene, nav, fx, {
    hit: () => false, heal: () => {}, knotThreat: () => false, nearestFreeKnot: () => null, shake: () => {}, say: () => {},
  });
  guards.setHold(true);
  // The row stands between Ajire's hut and the Acacia, facing the low sun; the camera stands on the sun side.
  const A0 = layout.buildings.find((b) => b.id === "A0")!;
  const toTree = new THREE.Vector2(-A0.pos[0], -A0.pos[1]).normalize();
  const sd = sunDirection(world.look);
  const sun = new THREE.Vector2(sd.x, sd.z).normalize();
  const face = Math.atan2(sun.x, sun.y);
  const side = new THREE.Vector2(-sun.y, sun.x);
  // A clear patch of ground: all five spots, and the camera 10 m sunward, free of walls and trunks.
  let centre = new THREE.Vector2(A0.pos[0], A0.pos[1]).addScaledVector(toTree, 17);
  search: for (let r = 10; r < 120; r += 4) for (let a = 0; a < 24; a++) {
    const c = new THREE.Vector2(A0.pos[0], A0.pos[1]).addScaledVector(toTree, r).add(new THREE.Vector2(Math.cos(a * 0.26), Math.sin(a * 0.26)).multiplyScalar(a ? 8 : 0));
    let ok = nav.open(c.x + sun.x * 10, c.y + sun.y * 10, 2) && nav.open(c.x + sun.x * 4, c.y + sun.y * 4, 2);
    for (let i = -3; i <= 3 && ok; i++) ok = nav.open(c.x + side.x * i * 2.3, c.y + side.y * i * 2.3, 2.6) && nav.open(c.x + side.x * i * 2.3 - sun.x * 4, c.y + side.y * i * 2.3 - sun.y * 4, 3);
    if (ok) { centre = c; break search; }
  }
  const spots = new Map<GuardKind, THREE.Vector3>();
  KINDS.forEach((k, i) => {
    const off = (i - 2) * 2.3;
    const x = centre.x + side.x * off, z = centre.y + side.y * off;
    const home = new THREE.Vector3(x - Math.sin(face) * 1.6, H(x, z), z - Math.cos(face) * 1.6); // summon steps 1.6 m out
    guards.summon(k, `show-${k}`, home, face);
    spots.set(k, new THREE.Vector3(x, H(x, z), z));
  });
  const view = p.get("view") ?? "lineup", kind = (p.get("k") ?? "askari") as GuardKind;
  let last = 0;
  const px = () => (renderer.getDrawingBufferSize(new THREE.Vector2()).y / 2) * camera.projectionMatrix.elements[5];
  const frame = (t: number, o: Record<string, unknown> = {}) => {
    const v = (o.view as string) ?? view, k = ((o.k as string) ?? kind) as GuardKind;
    const dt = Math.max(0, Math.min(0.1, t - last)); last = t;
    if (v === "lineup") {
      const c = new THREE.Vector3(centre.x, H(centre.x, centre.y), centre.y);
      camera.position.set(c.x + sun.x * 8.6, c.y + 2.3, c.z + sun.y * 8.6);
      camera.lookAt(c.x, c.y + 1.05, c.z); camera.fov = 46;
    } else {
      const g = spots.get(k)!, near = v === "close";
      const a = face + (near ? 0.42 : 0.25);
      const d = near ? 3.1 : 6.8;
      camera.position.set(g.x + Math.sin(a) * d, g.y + (near ? 1.45 : 1.9), g.z + Math.cos(a) * d);
      camera.lookAt(g.x, g.y + (near ? 1.15 : 2.2), g.z); camera.fov = near ? 38 : 58;
    }
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    guards.update(dt, t, [], new THREE.Vector3(0, -999, 0), 100, camera, px());
    fx.update(dt, t, px());
    world.update(t);
    world.render(t);
  };
  if (p.has("label")) {
    const k = kind; const M = MYTHIC[k], D = GUARDS[k];
    caption(view === "lineup" ? "Askari · Nyati · Mganga · Ngome · Nyota" : `<b>${D.name} · ${D.chess}</b><br>${M.title}<br><small>${M.theme} · ${M.palette}</small>`, "bl");
  }
  (window as unknown as { __mythic: unknown }).__mythic = {
    burst: (k: GuardKind, s = 1) => fx.burst(k, spots.get(k)!, s),
    debug: () => { const out: unknown[] = []; world.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.index?.count === 168) { const pa = m.geometry.attributes.position; out.push({ vis: m.visible, p0: [pa.getX(0), pa.getY(0), pa.getZ(0)], p59: [pa.getX(59), pa.getY(59), pa.getZ(59)], col: (m.material as THREE.MeshBasicMaterial).color.toArray(), parent: !!m.parent }); } }); return out; },
    kinds: KINDS,
  };
  addEventListener("resize", () => world.setSize(innerWidth, innerHeight));
  exposeCapture({ frame, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, guards: guards.list.length }) });
  if (!p.has("step")) { const t0 = performance.now(); renderer.setAnimationLoop(() => frame((performance.now() - t0) / 1000)); }
}
