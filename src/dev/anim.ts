// Dev view: Ajire's retargeted clips, gun and dagger. ?dev=anim&o={"aim":1,"speed":0,"act":"none","view":"side"}
import * as THREE from "three";
import { createRenderer } from "../render/renderer";
import { createWorld } from "../world/world";
import { exposeCapture } from "./capture";
import { createPlayer, type Act } from "../game/player";

export async function start(p: URLSearchParams): Promise<void> {
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 9000);
  const world = await createWorld(renderer, camera, { look: 0, village: false, grass: false, motes: false });
  const H = world.terrain.heightAt;
  const pl = await createPlayer(renderer);
  const x = 60, z = 90;
  pl.root.position.set(x, H(x, z), z);
  world.scene.add(pl.root);
  renderer.info.autoReset = false;
  let lastAct = "";
  const frame = (t: number, o: Record<string, unknown>) => {
    const view = (o.view as string) ?? "side";
    const y = pl.root.position.y;
    const cams: Record<string, [number, number, number]> = { side: [x + 3.2, y + 1.3, z], front: [x, y + 1.3, z + 3.4], back: [x + 0.6, y + 1.9, z - 2.6], close: [x + 1.2, y + 1.5, z + 0.9] };
    const c = cams[view] ?? cams.side;
    camera.position.set(...c);
    camera.lookAt(x, y + (view === "close" ? 1.3 : 1.0), z + (view === "back" ? 4 : 0));
    const act = (o.act as Act) ?? "none";
    if (act !== lastAct) { pl.act(act); lastAct = act; }
    const steps = Math.round((o.time as number ?? 0.6) * 30);
    for (let i = 0; i < (o.loop ? 1 : steps); i++) pl.update(1 / 30, { speed: (o.speed as number) ?? 0, stance: ((o.stance as number) ?? 0) as 0, air: false, slide: -1, sprint: !!o.sprint, moveAngle: (o.angle as number) ?? 0, aim: (o.aim as number) ?? 0, pitch: (o.pitch as number) ?? 0 });
    world.update(t);
    renderer.info.reset();
    world.render(t);
  };
  addEventListener("resize", () => world.setSize(innerWidth, innerHeight));
  exposeCapture({ frame: (t, o) => frame(t, o ?? {}), info: () => ({ calls: renderer.info.render.calls }) });
  if (!p.has("capture")) {
    const o = JSON.parse(p.get("o") || "{}");
    o.loop = true;
    const t0 = performance.now();
    renderer.setAnimationLoop(() => frame((performance.now() - t0) / 1000, o));
  }
}
