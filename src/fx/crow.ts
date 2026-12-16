import * as THREE from "three";
import { loadGlb } from "./skingear";

/**
 * Griot as a crow (Meshy model, wings spread, CREDITS.md). The wings beat all the time (owner, 16 Dec: "wings
 * flapping constantly"): a vertex shader folds each wing about its shoulder, the tips lagging the roots, so one
 * still model flies. Used by the film (her change in the hut) and by play (beside Ajire).
 */
export interface Crow {
  root: THREE.Group;
  ready: boolean;
  /** Step the wing beat. beat: beats per second; amp: how far the wings swing (radians at the tip). */
  update(dt: number, beat?: number, amp?: number): void;
  /** A gold glow over the feathers (the film's change), 0..1. */
  glow(k: number): void;
}

export function createCrow(renderer: THREE.WebGLRenderer, size = 0.62): Crow {
  const root = new THREE.Group(); root.name = "griot-crow";
  const U = { uPh: { value: 0 }, uAmp: { value: 0.75 }, uSpan: { value: 1 }, uBody: { value: 0.18 }, uAxis: { value: 0 } };
  let mat: THREE.MeshStandardMaterial | null = null;
  const crow: Crow = {
    root, ready: false,
    update(dt, beat = 4.2, amp = 0.75) { U.uPh.value += dt * beat * Math.PI * 2; U.uAmp.value += (amp - U.uAmp.value) * Math.min(1, dt * 6); },
    glow(k) { if (mat) { mat.emissive.set(k > 0 ? "#ffb24a" : "#3a3550"); mat.emissiveIntensity = k > 0 ? 0.9 + 5 * k : 0.9; } },
  };
  void loadGlb(renderer, "./assets/models/crow.glb").then((g) => {
    const sc = g.scene.clone(true);
    sc.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.castShadow = false; m.frustumCulled = false;
      const src = m.material as THREE.MeshStandardMaterial; if (!src.isMeshStandardMaterial) return;
      const mt = src.clone(); m.material = mt; mat = mt;
      mt.emissive.set("#3a3550"); mt.emissiveMap = mt.map; mt.emissiveIntensity = 0.9; mt.side = THREE.DoubleSide;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox!;
      // The span runs along the longer of x and z; the shader works on that axis.
      const sx = Math.max(-bb.min.x, bb.max.x), sz = Math.max(-bb.min.z, bb.max.z);
      U.uAxis.value = sx >= sz ? 0 : 1; U.uSpan.value = Math.max(sx, sz); U.uBody.value = U.uSpan.value * 0.2;
      mt.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uPh, uAmp, uSpan, uBody, uAxis;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            { float s = mix(transformed.x, transformed.z, uAxis);
              float a = abs(s);
              float w = smoothstep(uBody, uBody * 2.2, a);            // 0 on the body, 1 out on the wing
              float ou = (a - uBody) / max(1e-4, uSpan - uBody);      // 0 at the shoulder, 1 at the tip
              float ang = (sin(uPh - ou * 1.1) * 0.85 + 0.25) * uAmp * w; // down-stroke a touch longer, tips lag
              float r = max(0.0, a - uBody);
              float ns = sign(s) * (uBody + r * cos(ang));
              transformed.y += r * sin(ang) * w;
              if (uAxis < 0.5) transformed.x = mix(transformed.x, ns, w); else transformed.z = mix(transformed.z, ns, w);
              transformed.y += sin(uPh + 3.14159) * uSpan * 0.03; }`);
      };
      mt.customProgramCacheKey = () => "griot-crow-flap";
    });
    const box = new THREE.Box3().setFromObject(sc);
    const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    sc.scale.multiplyScalar(size / Math.max(1e-3, span));
    const c = new THREE.Box3().setFromObject(sc).getCenter(new THREE.Vector3());
    sc.position.sub(c);
    root.add(sc); crow.ready = true;
  }).catch(() => {});
  return crow;
}
