// Valin's dagger (BRIEF §3.4): the Keeper's blade that binds the Line, engraved with her name (glyph-lit). Three
// design options for the owner, each modelled in code: forged steel blade (extruded profile with a bevelled edge),
// a grip, a guard and a pommel, and her name in glyphs along the blade as an emissive inlay.
//   leaf  — a broad leaf blade with a raised spine (after Central African leaf-shaped knives)
//   curve — a curved blade with a long grip (after the curved swords and daggers of the Horn of Africa and Sudan)
//   cross — a straight double-edged blade with a cross-shaped pommel (after the Tuareg arm dagger)
import * as THREE from "three";
import { glyphWord } from "./glyphs";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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

  // The hilt in ONE mesh (budget pass, 15 Dec): grip, brass wire wrap, guard and pommel merged, each piece's colour and
  // metal in its vertices (was ten draws).
  const WOOD = "#3b2416", BRASS = "#b58a3e", LEATHER = "#2a1a10";
  const pieces: THREE.BufferGeometry[] = [];
  const piece = (g: THREE.BufferGeometry, col: string, metal: number, at: (m: THREE.Object3D) => void) => {
    const o = new THREE.Object3D(); at(o); o.updateMatrix();
    const geo = g.applyMatrix4(o.matrix);
    const n = geo.attributes.position.count, c = new THREE.Color(col), cs = new Float32Array(n * 3), ms = new Float32Array(n);
    for (let i = 0; i < n; i++) { cs.set([c.r, c.g, c.b], i * 3); ms[i] = metal; }
    geo.setAttribute("color", new THREE.BufferAttribute(cs, 3));
    geo.setAttribute("aMetal", new THREE.BufferAttribute(ms, 1));
    pieces.push(geo);
  };
  const gripLen = kind === "curve" ? 0.13 : 0.105;
  piece(new THREE.CylinderGeometry(0.0125, 0.014, gripLen, 12), kind === "cross" ? LEATHER : WOOD, 0, (o) => { o.rotation.z = Math.PI / 2; o.position.x = -gripLen / 2 - 0.008; });
  for (let i = 0; i < 6; i++) piece(new THREE.TorusGeometry(0.0138, 0.0018, 5, 16), BRASS, 1, (o) => { o.rotation.y = Math.PI / 2; o.position.x = -0.02 - i * (gripLen - 0.03) / 5; });
  piece(kind === "leaf" ? new THREE.SphereGeometry(0.02, 12, 8) : new THREE.BoxGeometry(0.012, kind === "cross" ? 0.06 : 0.045, 0.02), BRASS, 1, (o) => { if (kind === "leaf") o.scale.set(0.6, 1.3, 0.9); o.position.x = -0.004; });
  if (kind === "cross") {
    piece(new THREE.BoxGeometry(0.014, 0.07, 0.016), BRASS, 1, (o) => { o.position.x = -gripLen - 0.02; });
    piece(new THREE.BoxGeometry(0.045, 0.014, 0.016), BRASS, 1, (o) => { o.position.x = -gripLen - 0.02; });
  } else piece(new THREE.SphereGeometry(kind === "curve" ? 0.017 : 0.021, 14, 10), BRASS, 1, (o) => { o.position.x = -gripLen - 0.016; });
  const hiltMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  hiltMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aMetal; varying float vMetal;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMetal = aMetal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vMetal;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.0, 0.85, vMetal); roughnessFactor = mix(kRough, 0.35, vMetal);")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nfloat kRough = roughnessFactor;");
  };
  hiltMat.customProgramCacheKey = () => "dagger-hilt";
  const hilt = new THREE.Mesh(mergeGeometries(pieces)!, hiltMat);
  pieces.forEach((g) => g.dispose());
  root.add(hilt);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { root, glow: steel, setGlow(k) { steel.emissiveIntensity = 3.5 * k; } };
}
