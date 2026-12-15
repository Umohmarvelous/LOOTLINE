// Echoes (BRIEF §8): when Ajire dies his Echo, a ghost of him holding his gear, stays where he fell, saved in
// localStorage. Next run, reclaiming it (hold E beside it) returns the gear he carried (his Thread and spare rounds).
// Left too long (four minutes of the next run) it turns: a mini-boss with his old loadout rises there.
// The ghost: the mannequin operator kneeling (the library's Fixing_Kneeling), painted in Ajire's zones and lit pale
// from within; posed once, so it costs one draw and no animation while it waits.
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { loadGlb } from "../fx/skingear";
import { createFigure } from "../fx/figures";
import { createRetargeter } from "./retarget";

export interface EchoSave { x: number; z: number; thread: number; rounds: number; at: number }
const KEY = "lootline.echo";
export const ECHO_TURNS = 240; // seconds of the next run before it turns

export function loadEcho(): EchoSave | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as EchoSave) : null; } catch { return null; }
}
export function saveEcho(e: EchoSave | null) {
  try { if (e) localStorage.setItem(KEY, JSON.stringify(e)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}

export async function createEchoFigure(renderer: THREE.WebGLRenderer, scene: THREE.Scene, H: (x: number, z: number) => number) {
  const [man, u1] = await Promise.all([loadGlb(renderer, "./assets/chars/mannequin.glb"), loadGlb(renderer, "./assets/anim/ual1.glb")]) as GLTF[];
  const rt = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
  const clips = new Map<string, THREE.AnimationClip>();
  const kneel = rt.clip("Fixing_Kneeling"); if (kneel) clips.set("kneel", kneel);
  const fig = await createFigure(renderer, clips, "ajire-mannequin");
  fig.mat.emissive.set("#9fc4ff"); fig.mat.emissiveIntensity = 0.9;
  fig.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.castShadow = false; });
  fig.root.visible = false;
  scene.add(fig.root);
  let shown = false;
  return {
    /** Kneel the ghost at (x, z), facing yaw; null hides it. */
    place(e: EchoSave | null, yaw = 0) {
      shown = !!e;
      fig.root.visible = shown;
      if (!e) return;
      fig.root.position.set(e.x, H(e.x, e.z), e.z); fig.root.rotation.y = yaw;
      if (clips.has("kneel")) fig.pose("kneel", 0.6);
    },
    /** The ghost breathes its pale light. */
    update(t: number) { if (shown) fig.mat.emissiveIntensity = 0.75 + 0.25 * Math.sin(t * 1.7); },
    get pos() { return fig.root.position; },
    get shown() { return shown; },
  };
}
export type EchoFigure = Awaited<ReturnType<typeof createEchoFigure>>;
