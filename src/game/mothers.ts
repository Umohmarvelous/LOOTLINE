// Chapter II's captive mothers (docs/specs/chapters.md): three village mothers the Eleni bound with black rope at the
// village edge. Ajire cuts the rope (hold E, 1.6 s), she rises and follows him; while Eleni are close she crouches and
// waits; at the Acacia she is home (a nod, a gold glow, gone). Bodies: the mannequin in the zone shader, like the
// families (owner: no code-built models). The black-rope ring is an effect (a shaded ring of glyph rope, no model).
import * as THREE from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { loadGlb } from "../fx/skingear";
import { zoneMaterial, type Zones } from "../fx/figures";
import { createRetargeter } from "./retarget";

const LOOKS: Zones[] = [
  { skin: "#3e2418", torso: "#22305e", hips: "#22305e", legs: "#22305e", arms: "#3e2418", feet: "#2a1c12", pattern: 3, trim: "#e8dcc4", headtie: 1 },
  { skin: "#4a2c1d", torso: "#8a3a1e", hips: "#5a3a22", legs: "#5a3a22", arms: "#4a2c1d", feet: "#2a1c12", pattern: 1, trim: "#d8b778", headtie: 1 },
  { skin: "#5a3522", torso: "#e8dcc4", hips: "#2a3a6a", legs: "#2a3a6a", arms: "#5a3522", feet: "#2a1c12", pattern: 5, trim: "#c08a3a", headtie: 1 },
];

export type MotherState = "captive" | "cutting" | "following" | "hiding" | "home" | "gone";
interface Mother {
  root: THREE.Group; mixer: THREE.AnimationMixer; mat: THREE.MeshStandardMaterial; ring: THREE.Mesh; act: THREE.AnimationAction | null;
  state: MotherState; pos: THREE.Vector3; yaw: number; t: number; cut: number; camp: THREE.Vector3;
}

const RING_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const RING_FS = `uniform float uT; uniform float uCut; varying vec2 vUv;
  void main(){
    float strand = abs(sin(vUv.x * 180.0 + vUv.y * 6.283)) ;
    float glyph = step(0.82, fract(vUv.x * 24.0)) * step(0.3, vUv.y) * step(vUv.y, 0.7);
    float pulse = 0.5 + 0.5 * sin(uT * 3.0 - vUv.x * 40.0);
    vec3 base = mix(vec3(0.015, 0.01, 0.02), vec3(0.06, 0.03, 0.08), strand);
    vec3 glow = vec3(0.45, 0.12, 0.7) * glyph * (0.4 + 0.6 * pulse) * (1.0 - uCut);
    vec3 burn = vec3(1.0, 0.62, 0.2) * uCut * step(fract(vUv.x * 3.0), uCut) * 2.0;
    gl_FragColor = vec4(base + glow + burn, 1.0);
  }`;

export async function createMothers(renderer: THREE.WebGLRenderer, scene: THREE.Scene, H: (x: number, z: number) => number) {
  const [man, u1, u2] = await Promise.all(["./assets/chars/mannequin.glb", "./assets/anim/ual1.glb", "./assets/anim/ual2.glb"].map((u) => loadGlb(renderer, u))) as GLTF[];
  const rt1 = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
  const rt2 = createRetargeter(u2.scene, "ue", u2.animations, man.scene, "ue");
  const clips = new Map<string, THREE.AnimationClip>();
  for (const n of ["Sitting_Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Crouch_Idle_Loop", "Idle_Loop"]) { const c = rt1.clip(n); if (c) clips.set(n, c); }
  for (const n of ["Yes"]) { const c = rt2.clip(n); if (c) clips.set(n, c); }

  const group = new THREE.Group(); group.name = "mothers"; scene.add(group);
  const ringGeo = new THREE.TorusGeometry(0.62, 0.05, 6, 48); ringGeo.rotateX(Math.PI / 2);
  const list: Mother[] = LOOKS.map((z) => {
    const root = SkeletonUtils.clone(man.scene) as THREE.Group;
    const mat = zoneMaterial(z, false); mat.emissive.set("#ffb94a"); mat.emissiveIntensity = 0;
    const meshes: THREE.SkinnedMesh[] = [];
    root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) meshes.push(m); });
    const pick = meshes.find((m) => m.name === "lod1") ?? meshes.find((m) => !m.name.startsWith("lod")) ?? meshes[0];
    for (const m of meshes) { m.visible = m === pick; m.material = mat; m.castShadow = false; m.frustumCulled = false; }
    root.scale.setScalar(0.97); root.visible = false; group.add(root);
    const ring = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uCut: { value: 0 } }, vertexShader: RING_VS, fragmentShader: RING_FS }));
    ring.visible = false; group.add(ring);
    return { root, mixer: new THREE.AnimationMixer(root), mat, ring, act: null, state: "gone", pos: new THREE.Vector3(), yaw: 0, t: 0, cut: 0, camp: new THREE.Vector3() };
  });

  const play = (m: Mother, n: string, fade = 0.3, once = false) => {
    const c = clips.get(n); if (!c) return;
    const a = m.mixer.clipAction(c); if (a === m.act) return;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.play(); if (m.act) m.act.crossFadeTo(a, fade, false); m.act = a;
  };
  const tmp = new THREE.Vector3();
  let homeN = 0;

  return {
    group,
    list,
    /** Bind the mothers at their camps (chapter II start). */
    place(camps: THREE.Vector3[]) {
      homeN = 0;
      list.forEach((m, i) => {
        const c = camps[i]; if (!c) { m.state = "gone"; m.root.visible = m.ring.visible = false; return; }
        m.camp.copy(c); m.pos.copy(c).setY(H(c.x, c.z)); m.state = "captive"; m.t = 0; m.cut = 0; m.mat.emissiveIntensity = 0;
        m.yaw = Math.atan2(-c.x, -c.z); // facing the village centre
        m.root.position.copy(m.pos); m.root.rotation.y = m.yaw; m.root.visible = true;
        m.ring.position.copy(m.pos).setY(m.pos.y + 0.45); m.ring.visible = true; (m.ring.material as THREE.ShaderMaterial).uniforms.uCut.value = 0;
        play(m, "Sitting_Idle_Loop", 0);
      });
    },
    reset() { homeN = 0; for (const m of list) { m.state = "gone"; m.root.visible = m.ring.visible = false; } },
    get home() { return homeN; },
    get free() { return list.filter((m) => m.state === "following" || m.state === "hiding" || m.state === "home").length; },
    /** The mother that matters to Ajire now: the one near him, or the one he leads. */
    near(aj: THREE.Vector3): Mother | null {
      const lead = list.find((m) => m.state === "following" || m.state === "hiding"); if (lead) return lead;
      let best: Mother | null = null, bd = 3.2;
      for (const m of list) if (m.state === "captive" || m.state === "cutting") { const d = m.pos.distanceTo(aj); if (d < bd) { bd = d; best = m; } }
      return best;
    },
    /** Where the arrow should point: the mother he leads goes to the Acacia; else the nearest captive. */
    objective(aj: THREE.Vector3, acacia: THREE.Vector3): THREE.Vector3 | null {
      if (list.some((m) => m.state === "following" || m.state === "hiding")) return acacia;
      let best: THREE.Vector3 | null = null, bd = Infinity;
      for (const m of list) if (m.state === "captive" || m.state === "cutting") { const d = m.pos.distanceTo(aj); if (d < bd) { bd = d; best = m.pos; } }
      return best;
    },
    /**
     * Per frame. holdE: [E] held near a captive. danger(p): Eleni within reach of p. Returns events: "freed" when a rope
     * is cut, "home" when one reaches the Acacia.
     */
    update(dt: number, t: number, aj: THREE.Vector3, holdE: boolean, danger: (p: THREE.Vector3) => boolean, acacia: THREE.Vector3): Array<"freed" | "home" | "cutting"> {
      const ev: Array<"freed" | "home" | "cutting"> = [];
      for (const m of list) {
        if (m.state === "gone") continue;
        m.mixer.update(dt);
        const ring = m.ring.material as THREE.ShaderMaterial; ring.uniforms.uT.value = t;
        if (m.state === "captive" || m.state === "cutting") {
          const close = m.pos.distanceTo(aj) < 2.4;
          if (close && holdE) { if (m.state !== "cutting") ev.push("cutting"); m.state = "cutting"; m.cut += dt / 1.6; }
          else { m.state = "captive"; m.cut = Math.max(0, m.cut - dt); }
          ring.uniforms.uCut.value = m.cut;
          if (m.cut >= 1) { m.state = "following"; m.t = 0; m.ring.visible = false; play(m, "Yes", 0.2, true); ev.push("freed"); m.mat.emissiveIntensity = 0.6; }
          continue;
        }
        m.t += dt;
        m.mat.emissiveIntensity = Math.max(0, m.mat.emissiveIntensity - dt * 0.5);
        if (m.state === "home") {
          if (m.t > 3.2) { m.mat.emissiveIntensity = Math.min(3, m.mat.emissiveIntensity + dt * 3); }
          if (m.t > 4.5) { m.state = "gone"; m.root.visible = false; }
          continue;
        }
        if (m.t < 1.4) continue; // the nod
        const toTree = Math.hypot(acacia.x - m.pos.x, acacia.z - m.pos.z);
        if (toTree < 7) { m.state = "home"; m.t = 0; play(m, "Idle_Loop", 0.4); m.mat.emissiveIntensity = 1.5; homeN++; ev.push("home"); continue; }
        if (danger(m.pos)) { if (m.state !== "hiding") { m.state = "hiding"; play(m, "Crouch_Idle_Loop", 0.3); } continue; }
        if (m.state === "hiding") m.state = "following";
        // Follow 2.2 m behind him; walk, or jog when he is far.
        tmp.set(aj.x - m.pos.x, 0, aj.z - m.pos.z);
        const d = tmp.length();
        if (d > 2.2) {
          const speed = d > 7 ? 4.2 : 2.1;
          tmp.normalize(); m.pos.addScaledVector(tmp, Math.min(d - 2.2, speed * dt)); m.pos.y = H(m.pos.x, m.pos.z);
          m.yaw = Math.atan2(tmp.x, tmp.z); play(m, d > 7 ? "Jog_Fwd_Loop" : "Walk_Loop", 0.25);
        } else play(m, "Idle_Loop", 0.4);
        m.root.position.copy(m.pos); m.root.rotation.y = m.yaw;
      }
      return ev;
    },
  };
}
export type Mothers = Awaited<ReturnType<typeof createMothers>>;
