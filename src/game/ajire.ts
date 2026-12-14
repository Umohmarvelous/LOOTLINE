// Ajire, placeholder (BRIEF §7, walking skeleton): a 1.8 m figure built from primitives, with a walk cycle (legs and
// arms swing, body bobs), a run lean and a dodge roll. The real model replaces this; the controller only uses `root`,
// `animate` and the facing angle.
import * as THREE from "three";
import type { Pose } from "./controller";

export interface AjireFigure {
  root: THREE.Group;
  /** Pose from the controller (src/game/controller.ts); dt in seconds. */
  animate(pose: Pose, dt: number): void;
}

export function createAjire(): AjireFigure {
  const root = new THREE.Group();
  root.name = "ajire";
  // body pivots at the hips (rolls turn round its centre); parts hang in `parts`, offset back down to the feet.
  const CENTRE = 0.9;
  const body = new THREE.Group();
  const parts = new THREE.Group();
  parts.position.y = -CENTRE;
  body.add(parts);
  root.add(body);
  const robe = new THREE.MeshStandardMaterial({ color: "#3a2c46", roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({ color: "#1f1813", roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: "#4a2c1e", roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: "#c08a3a", roughness: 0.4, metalness: 0.6, emissive: "#3a1d06" });

  const limb = (r: number, len: number, mat: THREE.Material) => {
    // A capsule hanging down from its pivot (hip or shoulder).
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len - 2 * r, 4, 10), mat);
    m.position.y = -len / 2;
    pivot.add(m);
    return pivot;
  };
  const hipY = 0.92;
  const legL = limb(0.075, 0.92, cloth), legR = limb(0.075, 0.92, cloth);
  legL.position.set(-0.11, hipY, 0);
  legR.position.set(0.11, hipY, 0);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 12), robe);
  torso.position.y = hipY + 0.29;
  torso.scale.z = 0.7;
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.182, 0.07, 12), gold);
  sash.position.y = hipY + 0.05;
  sash.scale.z = 0.72;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin);
  neck.position.y = hipY + 0.64;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin);
  head.position.y = hipY + 0.8;
  head.scale.set(0.92, 1.05, 1);
  const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), cloth);
  wrap.position.y = hipY + 0.82;
  const armL = limb(0.055, 0.66, robe), armR = limb(0.055, 0.66, robe);
  armL.position.set(-0.25, hipY + 0.56, 0);
  armR.position.set(0.25, hipY + 0.56, 0);
  // A short strap across the back (reads which way he faces from behind).
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.03), gold);
  strap.position.set(0, hipY + 0.33, -0.13);
  strap.rotation.z = 0.7;
  parts.add(legL, legR, torso, sash, neck, head, wrap, armL, armR, strap);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = false; });

  let phase = 0, lean = 0;
  return {
    root,
    animate(pose, dt) {
      const { speed, stance, air, slide, back } = pose;
      const run = speed > 6.5;
      const stride = run ? 1.25 : speed > 3 ? 1.0 : 0.7; // metres per half step
      phase += (back ? -1 : 1) * (speed / stride) * Math.PI * dt;
      const amp = Math.min(1, speed / 3) * (run ? 0.8 : 0.55) * (stance === 2 ? 0.5 : 1);
      const s = Math.sin(phase);
      const k = Math.min(1, dt * 12);
      const ease = (o: THREE.Object3D, x: number) => { o.rotation.x += (x - o.rotation.x) * k; };
      lean += (((run ? 0.2 : speed > 0.5 ? 0.06 : 0) * (back ? -0.5 : 1)) - lean) * Math.min(1, dt * 8);
      let y = CENTRE, rx = lean;
      if (slide >= 0) { y = CENTRE - 0.45; rx = -0.55; ease(legL, -1.3); ease(legR, -1.1); ease(armL, -0.4); ease(armR, -0.9); }
      else if (air) { y = CENTRE + 0.05; rx = 0.05; ease(legL, -0.9); ease(legR, 0.3); ease(armL, -1.4); ease(armR, -1.2); }
      else if (stance === 2) { y = 0.18; rx = Math.PI / 2 - 0.05; ease(legL, s * amp * 0.5); ease(legR, -s * amp * 0.5); ease(armL, -2.6 + s * amp); ease(armR, -2.6 - s * amp); }
      else if (stance === 1) { y = CENTRE - 0.32; rx = 0.35 + lean; ease(legL, -0.9 + s * amp); ease(legR, -0.9 - s * amp); ease(armL, -0.6 - s * amp * 0.6); ease(armR, -0.6 + s * amp * 0.6); }
      else { y = CENTRE + Math.abs(Math.cos(phase)) * Math.min(1, speed / 3) * 0.05; ease(legL, s * amp); ease(legR, -s * amp); ease(armL, -s * amp * 0.8); ease(armR, s * amp * 0.8); }
      body.position.y += (y - body.position.y) * k;
      body.rotation.x += (rx - body.rotation.x) * k;
    },
  };
}
