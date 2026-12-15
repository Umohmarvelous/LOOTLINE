// Lamp-stands at the knots (owner, 15 Dec: "fire holders (or whatever they call them) that were used as lamp, placed near
// each houses, these fire holders will have fire at the top that brights, these are the places the knots will be ties
// to"). Each house's knot spot gets a forked pole of dead quiver-tree wood (Poly Haven, CC0) with a terracotta bowl
// seated in its fork (Poly Haven, CC0); the Line is tied round the pole. A flame burns in the bowl, by the house's
// state: embers while it is open, a bright fire once its knot is tied, a pulse while it is struck, out when it breaks.
// Budget: poles and bowls are two batched draws (src/world/lodbatch.ts), every flame one instanced draw, the pools of
// light they throw on the ground one more; no lights are added (BRIEF §12: one sun).
import * as THREE from "three";
import { gltfLoader } from "../render/renderer";
import { LodBatch } from "../world/lodbatch";

export interface LampSpot { pos: THREE.Vector3; face: number }

const FLAME_VS = /* glsl */ `
  attribute vec2 aLamp; // level 0..1, seed
  varying vec2 vUv; varying vec2 vLamp;
  void main(){
    vUv = uv; vLamp = aLamp;
    // A quad turned to the camera about the vertical (cylindrical billboard), standing on the bowl.
    vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 toCam = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z));
    vec3 right = vec3(toCam.z, 0.0, -toCam.x);
    float k = (0.35 + 0.65 * aLamp.x) * length(instanceMatrix[0].xyz); // the instance's scale sizes the flame
    vec3 wp = c.xyz + right * position.x * k + vec3(0.0, position.y * k, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;
const FLAME_FS = /* glsl */ `
  uniform float uTime; varying vec2 vUv; varying vec2 vLamp;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main(){
    float lv = vLamp.x; if (lv < 0.01) discard;
    // A teardrop that licks upward: noise carried up the flame bends its sides; a steady pace, never a strobe.
    float t = uTime * 1.3 + vLamp.y * 7.0;
    vec2 p = vec2(vUv.x - 0.5, vUv.y);
    float wob = (n(vec2(p.y * 3.0 - t, vLamp.y * 5.0)) - 0.5) * 0.22 * p.y;
    float w = mix(0.42, 0.03, pow(p.y, 0.7)) * (0.85 + 0.3 * n(vec2(t * 0.7, vLamp.y)));
    // Two or three tongues: the flame splits near its top.
    w *= 1.0 - 0.35 * smoothstep(0.45, 0.9, p.y) * (0.5 + 0.5 * sin(p.x * 26.0 + t * 1.7));
    float body = 1.0 - smoothstep(w * 0.6, w, abs(p.x - wob));
    float lick = n(vec2(p.x * 6.0, p.y * 4.0 - t * 1.6));
    float shape = body * smoothstep(0.0, 0.08, p.y) * (1.0 - smoothstep(0.55 + 0.35 * lick, 1.0, p.y));
    float core = (1.0 - smoothstep(0.0, w * 0.55, abs(p.x - wob))) * (1.0 - smoothstep(0.1, 0.55, p.y));
    vec3 col = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.78, 0.38), core) * (1.2 + 2.6 * lv);
    // Embers only (an open house): a low red glow in the bowl.
    float ember = (1.0 - smoothstep(0.0, 0.22, p.y)) * (1.0 - smoothstep(0.1, 0.32, abs(p.x)));
    col = mix(vec3(0.7, 0.12, 0.02) * ember * 1.6, col * shape, smoothstep(0.15, 0.35, lv));
    gl_FragColor = vec4(col, 1.0);
  }`;
const POOL_FS = /* glsl */ `
  varying vec2 vUv; varying vec2 vLamp;
  void main(){ float r = length(vUv - 0.5) * 2.0; float g = exp(-r * r * 3.5) * (1.0 - smoothstep(0.8, 1.0, r));
    gl_FragColor = vec4(vec3(1.0, 0.5, 0.18) * g * 0.22 * smoothstep(0.15, 1.0, vLamp.x), 1.0); }`;
const POOL_VS = /* glsl */ `
  attribute vec2 aLamp; varying vec2 vUv; varying vec2 vLamp;
  void main(){ vUv = uv; vLamp = aLamp; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;

export async function createLamps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, spots: LampSpot[], H: (x: number, z: number) => number) {
  const loader = gltfLoader(renderer);
  const [pole, bowl] = await Promise.all([loader.loadAsync("./assets/props/forkpole.glb"), loader.loadAsync("./assets/props/terracotta.glb")]);
  const mesh = (g: THREE.Object3D, n: string) => { let m: THREE.Mesh | undefined; g.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh && (o.name === n || o.parent?.name === n)) m = o as THREE.Mesh; }); if (!m) throw new Error(`no ${n}`); m.updateWorldMatrix(true, false); return m; };
  const lv = (g: THREE.Object3D, bands: number[]) => ["lod0", "lod1", "lod2"].map((l, k) => { const m = mesh(g, l); return { geometry: m.geometry, local: m.matrixWorld.clone(), maxDist: bands[k] }; });
  // The fork: the centre of the pole's top fifth, a little below its highest point (the bowl sits between the prongs).
  const p0 = mesh(pole.scene, "lod0"), pp = p0.geometry.attributes.position, v = new THREE.Vector3();
  let top = -Infinity;
  for (let i = 0; i < pp.count; i++) top = Math.max(top, v.fromBufferAttribute(pp, i).applyMatrix4(p0.matrixWorld).y);
  const fork = new THREE.Vector3(); let nf = 0;
  for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i).applyMatrix4(p0.matrixWorld); if (v.y > top * 0.8) { fork.add(v); nf++; } }
  fork.multiplyScalar(1 / Math.max(1, nf)); fork.y = top * 0.86;
  const BOWL = 0.75; // the bowl at three quarters of its file size (about 0.26 m tall)
  const poles: THREE.Matrix4[] = [], bowls: THREE.Matrix4[] = [], flames: THREE.Vector3[] = [];
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const s of spots) {
    const yaw = s.face + Math.PI * 0.5;
    q.setFromAxisAngle(Y, yaw);
    const base = new THREE.Vector3(s.pos.x, H(s.pos.x, s.pos.z) - 0.08, s.pos.z);
    poles.push(new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1, 1)));
    const f = fork.clone().applyQuaternion(q).add(base);
    bowls.push(new THREE.Matrix4().compose(f.clone().setY(f.y - 0.06), q, new THREE.Vector3(BOWL, BOWL, BOWL)));
    flames.push(f.clone().setY(f.y + 0.34 * BOWL - 0.08));
  }
  const group = new THREE.Group();
  group.name = "lamps";
  const pb = new LodBatch(p0.material as THREE.Material, "lamp-poles");
  pb.add(lv(pole.scene, [20, 70, 220]), poles, undefined, { geometry: mesh(pole.scene, "lod2").geometry, local: mesh(pole.scene, "lod2").matrixWorld.clone() });
  pb.build();
  const bb = new LodBatch(mesh(bowl.scene, "lod0").material as THREE.Material, "lamp-bowls");
  bb.add(lv(bowl.scene, [14, 50, 160]), bowls);
  bb.build();
  group.add(pb.group, bb.group);

  // Flames and their pools of light: one instanced draw each.
  const N = spots.length;
  const aLamp = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  for (let i = 0; i < N; i++) aLamp.setXY(i, 0.15, Math.random());
  const fq = new THREE.PlaneGeometry(0.95, 1.35).translate(0, 0.62, 0);
  fq.setAttribute("aLamp", aLamp);
  const fMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: FLAME_VS, fragmentShader: FLAME_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const fl = new THREE.InstancedMesh(fq, fMat, N);
  const m4 = new THREE.Matrix4();
  flames.forEach((p, i) => fl.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
  fl.frustumCulled = false; fl.renderOrder = 4;
  const pg = new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2);
  pg.setAttribute("aLamp", aLamp);
  const pMat = new THREE.ShaderMaterial({ vertexShader: POOL_VS, fragmentShader: POOL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const pools = new THREE.InstancedMesh(pg, pMat, N);
  spots.forEach((s, i) => pools.setMatrixAt(i, m4.makeTranslation(s.pos.x, H(s.pos.x, s.pos.z) + 0.06, s.pos.z)));
  pools.frustumCulled = false; pools.renderOrder = 2;
  group.add(fl, pools);
  scene.add(group);
  const want = new Float32Array(N).fill(0.15);

  return {
    group,
    /** A lamp's fire, 0 out .. 0.15 embers .. 1 a full fire (eases toward it). */
    set(i: number, level: number) { want[i] = level; },
    update(dt: number, t: number, cam: THREE.Camera) {
      fMat.uniforms.uTime.value = t;
      let changed = false;
      for (let i = 0; i < N; i++) {
        const cur = aLamp.getX(i), nx = cur + (want[i] - cur) * Math.min(1, dt * 1.5);
        if (Math.abs(nx - cur) > 1e-4) { aLamp.setX(i, nx); changed = true; }
      }
      if (changed) aLamp.needsUpdate = true;
      pb.update(cam.position); bb.update(cam.position);
    },
    dispose() { scene.remove(group); },
  };
}
export type Lamps = Awaited<ReturnType<typeof createLamps>>;

/**
 * A few loose flames with the lamp-stands' shader (one program with theirs, so nothing new compiles): the opening
 * film's oil lamp. level 0 out .. 1 a full fire; size scales the 0.95 x 1.35 m flame card.
 */
export function createFlames(n: number) {
  const aLamp = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  for (let i = 0; i < n; i++) aLamp.setXY(i, 1, Math.random());
  const fq = new THREE.PlaneGeometry(0.95, 1.35).translate(0, 0.62, 0);
  fq.setAttribute("aLamp", aLamp);
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: FLAME_VS, fragmentShader: FLAME_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(fq, mat, n);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  return {
    mesh,
    place(i: number, p: THREE.Vector3, size: number) { mesh.setMatrixAt(i, m4.compose(p, q, new THREE.Vector3(size, size, size))); mesh.instanceMatrix.needsUpdate = true; },
    set(i: number, level: number) { if (aLamp.getX(i) !== level) { aLamp.setX(i, level); aLamp.needsUpdate = true; } },
    update(t: number) { mat.uniforms.uTime.value = t; },
  };
}
