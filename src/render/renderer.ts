// One renderer for the game and the dev views: ACES, sRGB, PCF soft shadows, capped pixel ratio.
import * as THREE from "three";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export const capture = new URLSearchParams(location.search).has("capture");

export function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: false, // SMAA runs in post
    powerPreference: "high-performance",
    preserveDrawingBuffer: capture, // headless screenshots read the last frame
  });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  return renderer;
}

let ktx2: KTX2Loader | null = null;
export function ktx2Loader(renderer: THREE.WebGLRenderer): KTX2Loader {
  if (!ktx2) ktx2 = new KTX2Loader().setTranscoderPath("./basis/").detectSupport(renderer);
  return ktx2;
}

export function gltfLoader(renderer: THREE.WebGLRenderer): GLTFLoader {
  return new GLTFLoader().setKTX2Loader(ktx2Loader(renderer)).setMeshoptDecoder(MeshoptDecoder);
}

/** Count triangles of every mesh under a root (instanced meshes count each instance). */
export function countTriangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const g = m.geometry;
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3;
    n += t * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return n;
}
