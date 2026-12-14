// Valin's dagger (BRIEF §3.4): the Keeper's blade that binds the Line, engraved with her name (glyph-lit). Three
// design options for the owner, each modelled in code: forged steel blade (extruded profile with a bevelled edge),
// a grip, a guard and a pommel, and her name in glyphs along the blade as an emissive inlay.
//   leaf  — a broad leaf blade with a raised spine (after Central African leaf-shaped knives)
//   curve — a curved blade with a long grip (after the curved swords and daggers of the Horn of Africa and Sudan)
//   cross — a straight double-edged blade with a cross-shaped pommel (after the Tuareg arm dagger)
import * as THREE from "three";
import { glyphWord } from "./glyphs";

export type DaggerKind = "leaf" | "curve" | "cross";

function bladeShape(kind: DaggerKind): THREE.Shape {
  const s = new THREE.Shape();
  if (kind === "leaf") {
    s.moveTo(0, -0.016); s.bezierCurveTo(0.07, -0.034, 0.16, -0.036, 0.24, 0); s.bezierCurveTo(0.16, 0.036, 0.07, 0.034, 0, 0.016); s.lineTo(0, -0.016);
  } else if (kind === "curve") {
    s.moveTo(0, -0.014); s.bezierCurveTo(0.1, -0.024, 0.2, -0.01, 0.27, 0.05); s.bezierCurveTo(0.2, 0.012, 0.1, 0.012, 0, 0.014); s.lineTo(0, -0.014);
  } else {
    s.moveTo(0, -0.014); s.lineTo(0.17, -0.012); s.quadraticCurveTo(0.21, -0.008, 0.225, 0); s.quadraticCurveTo(0.21, 0.008, 0.17, 0.012); s.lineTo(0, 0.014); s.lineTo(0, -0.014);
  }
  return s;
}

export interface Dagger { root: THREE.Group; glow: THREE.MeshStandardMaterial; setGlow(k: number): void }

export function createDagger(kind: DaggerKind): Dagger {
  const root = new THREE.Group();
  root.name = `dagger-${kind}`;
  // Blade: thin extrusion with a bevel that makes the edges.
  const geo = new THREE.ExtrudeGeometry(bladeShape(kind), { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.004, bevelSegments: 2, curveSegments: 24 });
  geo.translate(0, 0, -0.001);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  // Name inlay: Valin's name in glyphs along the middle of the blade (UVs of the faces are the shape's x, y).
  const len = bb.max.x - bb.min.x, wid = bb.max.y - bb.min.y;
  const cv = document.createElement("canvas");
  cv.width = 1024; cv.height = Math.round(1024 * wid / len);
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height);
  const word = glyphWord("VALIN", Math.round(cv.height * 0.42));
  g.drawImage(word, cv.width * 0.16, cv.height * (kind === "curve" ? 0.46 : 0.29));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.repeat.set(1 / len, 1 / wid);
  tex.offset.set(-bb.min.x / len, -bb.min.y / wid);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const steel = new THREE.MeshStandardMaterial({
    color: "#a7a6a2", metalness: 0.9, roughness: 0.34, emissive: "#ffb347", emissiveMap: tex, emissiveIntensity: 3.5,
  });
  // Forge patina: darker toward the grip, bright on the edge.
  steel.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float edge = smoothstep(0.0015, 0.003, abs(vP.z));
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.12, vP.x)) * mix(1.0, 1.25, edge);
        float eng = texture2D(emissiveMap, (vec3(vP.xy, 1.0) * mat3(${(1 / len).toFixed(5)}, 0.0, ${(-bb.min.x / len).toFixed(5)}, 0.0, ${(1 / wid).toFixed(5)}, ${(-bb.min.y / wid).toFixed(5)}, 0.0, 0.0, 1.0)).xy).r;
        diffuseColor.rgb *= 1.0 - eng * 0.7;`);
  };
  const blade = new THREE.Mesh(geo, steel);
  blade.castShadow = true;
  root.add(blade);

  const wood = new THREE.MeshStandardMaterial({ color: "#3b2416", roughness: 0.6 });
  const brass = new THREE.MeshStandardMaterial({ color: "#b58a3e", metalness: 0.85, roughness: 0.35 });
  const leather = new THREE.MeshStandardMaterial({ color: "#2a1a10", roughness: 0.85 });
  const gripLen = kind === "curve" ? 0.13 : 0.105;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.014, gripLen, 12), kind === "cross" ? leather : wood);
  grip.rotation.z = Math.PI / 2;
  grip.position.x = -gripLen / 2 - 0.008;
  root.add(grip);
  // Brass wire wrap.
  for (let i = 0; i < 6; i++) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.0138, 0.0018, 5, 16), brass);
    w.rotation.y = Math.PI / 2;
    w.position.x = -0.02 - i * (gripLen - 0.03) / 5;
    root.add(w);
  }
  // Guard.
  const guard = new THREE.Mesh(kind === "leaf" ? new THREE.SphereGeometry(0.02, 12, 8) : new THREE.BoxGeometry(0.012, kind === "cross" ? 0.06 : 0.045, 0.02), brass);
  if (kind === "leaf") guard.scale.set(0.6, 1.3, 0.9);
  guard.position.x = -0.004;
  root.add(guard);
  // Pommel.
  if (kind === "cross") {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.07, 0.016), brass);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.016), brass);
    p1.position.x = p2.position.x = -gripLen - 0.02;
    root.add(p1, p2);
  } else {
    const p = new THREE.Mesh(new THREE.SphereGeometry(kind === "curve" ? 0.017 : 0.021, 14, 10), brass);
    p.position.x = -gripLen - 0.016;
    root.add(p);
  }
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { root, glow: steel, setGlow(k) { steel.emissiveIntensity = 3.5 * k; } };
}
