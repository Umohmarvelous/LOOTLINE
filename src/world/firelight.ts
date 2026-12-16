// Warm local light for the locked look (BRIEF §10, targets F1–F4: every doorway glows from a hearth inside).
// Each doorway gets an emissive card set into the opening (one instanced draw call), and a small pool of point lights
// moves to the doorways nearest the camera so walls and ground in front of them catch the firelight. The pool size
// is fixed, so moving lights never recompiles a shader.
import * as THREE from "three";
import type { Door } from "./village";

export function createFirelight(doors: Door[], poolSize = 6, torches: THREE.Vector3[] = []) {
  const group = new THREE.Group();
  group.name = "firelight";

  // ---- doorway cards ----
  const uniforms = { uTime: { value: 0 }, uFire: { value: 1 }, uCol: { value: new THREE.Color("#ff7a26") }, uCore: { value: new THREE.Color("#ffc46a") } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed; varying vec2 vUv; varying float vSeed;
      void main(){ vUv = uv; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFire; uniform vec3 uCol, uCore; varying vec2 vUv; varying float vSeed;
      void main(){
        // Brightest low down where the hearth is, soft at the sides, a slow flicker per house.
        float x = abs(vUv.x - 0.5) * 2.0;
        float side = 1.0 - smoothstep(0.55, 1.0, x);
        float v = mix(1.0, 0.35, smoothstep(0.0, 1.0, vUv.y));
        float fl = 0.82 + 0.1 * sin(uTime * 7.3 + vSeed * 40.0) + 0.08 * sin(uTime * 13.1 + vSeed * 17.0);
        // A lit interior, not a light bulb: deep orange above, hotter near the hearth, a darker band where the far
        // wall meets the floor.
        float band = 1.0 - 0.35 * smoothstep(0.18, 0.3, vUv.y) * (1.0 - smoothstep(0.3, 0.45, vUv.y));
        vec3 c = mix(uCol, uCore, pow(1.0 - vUv.y, 2.0) * (1.0 - x * 0.6)) * v * side * band * fl * uFire * 1.7;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const seeds = new Float32Array(doors.length);
  const cards = new THREE.InstancedMesh(card, mat, Math.max(doors.length, 1));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  doors.forEach((d, i) => {
    // Set back 0.18 m into the opening so the door frame hides the card's edges.
    const yaw = Math.atan2(d.normal.x, d.normal.z);
    q.setFromAxisAngle(up, yaw);
    const base = d.pos.clone().addScaledVector(d.normal, -0.18);
    base.y -= d.height / 2;
    m.compose(base, q, new THREE.Vector3(d.width * 0.92, d.height * 0.96, 1));
    cards.setMatrixAt(i, m);
    seeds[i] = (i * 0.618) % 1;
  });
  card.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
  cards.count = doors.length;
  cards.frustumCulled = false;
  cards.renderOrder = 3;
  group.add(cards);

  // ---- point-light pool ----
  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < poolSize; i++) {
    const l = new THREE.PointLight(0xff8a3a, 0, 14, 2);
    l.castShadow = false;
    lights.push(l);
    group.add(l);
  }
  // Light sits just outside the doorway, low, where the hearth glow spills out.
  // The bushcraft torches join the pool (Phase 4): their light sits just above the flame.
  const spots = [...doors.map((d) => d.pos.clone().addScaledVector(d.normal, 0.9).setY(d.pos.y - d.height / 2 + 0.8)), ...torches.map((p) => p.clone().setY(p.y + 0.5))];
  let fire = 1;
  const order = spots.map((_, i) => i);
  return {
    group,
    set(o: { fire: number; colour?: string }) {
      fire = o.fire;
      uniforms.uFire.value = o.fire;
      if (o.colour) uniforms.uCol.value.set(o.colour);
    },
    update(t: number, camera: THREE.Camera) {
      uniforms.uTime.value = t;
      const cp = camera.position;
      order.sort((a, b) => spots[a].distanceToSquared(cp) - spots[b].distanceToSquared(cp));
      lights.forEach((l, k) => {
        const i = order[k];
        if (i === undefined) { l.intensity = 0; return; }
        l.position.copy(spots[i]);
        const dist = spots[i].distanceTo(cp);
        const fade = 1 - THREE.MathUtils.smoothstep(dist, 70, 110); // far doorways rely on their cards alone
        const fl = 0.85 + 0.1 * Math.sin(t * 7.3 + i * 3.1) + 0.05 * Math.sin(t * 17.0 + i);
        l.intensity = 16 * fire * fade * fl;
      });
    },
  };
}
