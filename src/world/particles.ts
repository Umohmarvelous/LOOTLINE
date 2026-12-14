// Embers and dust motes (BRIEF §10 locked look: "embers and dust", "dusty air with floating motes"). One Points draw
// call; every mote lives in a box that wraps around the camera, animated on the GPU from its seed.
import * as THREE from "three";

export function createMotes(count = 1600) {
  const seed = new Float32Array(count * 3), kind = new Float32Array(count);
  let s = 77;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < count; i++) { seed[i * 3] = r(); seed[i * 3 + 1] = r(); seed[i * 3 + 2] = r(); kind[i] = r() < 0.4 ? 1 : 0; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("seed", new THREE.BufferAttribute(seed, 3));
  g.setAttribute("kind", new THREE.BufferAttribute(kind, 1));
  const uniforms = {
    uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(60, 10, 60) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uEmber: { value: new THREE.Color("#ff9440") }, uDust: { value: new THREE.Color("#e8c9a0") },
    uEmberGain: { value: 1 }, uScale: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 seed; attribute float kind; uniform float uTime, uScale; uniform vec3 uCenter, uBox;
      varying float vKind; varying float vFlick; varying vec3 vDir;
      void main(){
        vec3 p = seed * uBox;
        if (kind > 0.5) { p.y += uTime * (0.5 + seed.x * 0.9); p.x += sin(uTime * 0.8 + seed.z * 40.0) * 0.9; p.z += cos(uTime * 0.6 + seed.y * 30.0) * 0.6; }
        else { p += vec3(sin(uTime * 0.13 + seed.y * 30.0), sin(uTime * 0.09 + seed.x * 20.0) * 0.4, cos(uTime * 0.11 + seed.z * 25.0)) * 1.6; }
        vec3 lo = uCenter - uBox * vec3(0.5, 0.15, 0.5);
        p = lo + mod(p - lo, uBox);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vKind = kind; vFlick = 0.6 + 0.4 * sin(uTime * (6.0 + seed.x * 9.0) + seed.y * 50.0);
        vDir = normalize(p - cameraPosition);
        gl_PointSize = clamp((kind > 0.5 ? 60.0 : 9.0) * uScale / max(-mv.z, 0.5), kind > 0.5 ? 2.5 : 1.0, kind > 0.5 ? 8.0 : 3.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uEmber, uDust, uSunDir; uniform float uEmberGain; varying float vKind; varying float vFlick; varying vec3 vDir;
      void main(){
        vec2 q = gl_PointCoord - 0.5; float r2 = dot(q, q);
        float a = vKind > 0.5 ? exp(-r2 * 60.0) + 0.25 * exp(-r2 * 12.0) : smoothstep(0.25, 0.0, r2); // embers: hot core, faint halo
        float fwd = pow(max(dot(vDir, uSunDir), 0.0), 6.0);   // dust lights up toward the sun
        vec3 c = vKind > 0.5 ? uEmber * 14.0 * uEmberGain * vFlick * vFlick : uDust * (0.012 + 0.35 * fwd);
        gl_FragColor = vec4(c * a, 1.0);
      }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return {
    points,
    update(t: number, camera: THREE.Camera) { uniforms.uTime.value = t; uniforms.uCenter.value.copy(camera.position); },
    set(o: { sunDir: THREE.Vector3; ember: number }) { uniforms.uSunDir.value.copy(o.sunDir); uniforms.uEmberGain.value = o.ember; },
  };
}
