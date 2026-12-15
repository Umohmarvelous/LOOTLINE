// Threat Sense (BRIEF §7) and the top-down view (Tab). Neither pauses the game.
// Threat Sense: for 5 s, every Eleni's next move shows as a red lane of painted chevron glyphs on the ground: a Hunter's line to its prey, a
// Severer's run to the spot it will cut, a Whisperer's firing lane, a Soul Thief's path to the door and on to its
// obelisk, a siege on a knot. One mesh, re-laid 10 times a second while it lasts.
// Top-down: the camera lifts over the whole village; knots show gold (healthy), flickering red (struck), black
// (broken) or grey (unknotted); Ajire, the guards, the Eleni and the obelisks stay marked. One point cloud.
import * as THREE from "three";

export function createThreat(scene: THREE.Scene, H: (x: number, z: number) => number) {
  const MAXL = 20, SEG = 16, V = MAXL * (SEG + 1) * 2;
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = new THREE.BufferAttribute(new Float32Array(V * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const heat = new THREE.BufferAttribute(new Float32Array(V), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", pos); geo.setAttribute("uv", uv); geo.setAttribute("aHeat", heat);
  const idx: number[] = [];
  for (let l = 0; l < MAXL; l++) for (let i = 0; i < SEG; i++) { const a = (l * (SEG + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
    vertexShader: /* glsl */ `attribute float aHeat; varying vec2 vUv; varying float vHeat; void main(){ vUv = uv; vHeat = aHeat; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    // Owner, 15 Dec: "The arrows should be the glyph design and should not glow". Each lane is a faint painted band with
    // a chevron glyph every 1.8 m (two strokes and a dot, the Line's stroke style) in dark red, dark gold when a soul is
    // carried; painted, not lit (alpha-blended, no additive glow, colours under the bloom threshold); creeping slowly.
    fragmentShader: /* glsl */ `uniform float uTime, uA; varying vec2 vUv; varying float vHeat;
      float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
      void main(){
        float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
        // One mark per 1.8 m along the lane, in metres (the lane is 0.9 m wide).
        vec2 p = vec2(fract(vUv.x / 1.8 - uTime * 0.25) * 1.8, (vUv.y - 0.5) * 0.9);
        float d = min(seg(p, vec2(0.55, 0.3), vec2(1.15, 0.0)), seg(p, vec2(0.55, -0.3), vec2(1.15, 0.0)));
        float ink = 1.0 - smoothstep(0.035, 0.055, d);
        float core = 1.0 - smoothstep(0.012, 0.026, d);
        float dotm = 1.0 - smoothstep(0.06, 0.08, length(p - vec2(0.3, 0.0)));
        float m = max(ink, dotm);
        vec3 ink0 = mix(vec3(0.32, 0.03, 0.02), vec3(0.34, 0.22, 0.04), vHeat);
        vec3 col = mix(ink0, vec3(0.55, 0.42, 0.3), core * 0.5);
        float band = 0.16 * smoothstep(0.0, 0.3, across);
        float a = clamp(m * 0.92 + band, 0.0, 1.0) * uA;
        gl_FragColor = vec4(mix(ink0 * 0.6, col, m), a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false;
  scene.add(mesh);
  let on = 0, alpha = 0, cool = 0, relay = 0;
  const api = {
    get active() { return on > 0; },
    get cooldown() { return cool; },
    /** Start it (5 s, then 12 s to recharge). Returns false while recharging. */
    trigger(): boolean { if (cool > 0 || on > 0) return false; on = 5; cool = 17; relay = 0; return true; },
    reset() { on = 0; cool = 0; alpha = 0; mesh.visible = false; },
    /** lanes: from → via (optional) → to, with heat 0 (red) .. 1 (gold: a soul-piece is being carried). */
    update(dt: number, t: number, lanes: () => Array<{ pts: THREE.Vector3[]; heat: number }>) {
      cool = Math.max(0, cool - dt); on = Math.max(0, on - dt);
      alpha += ((on > 0 ? 1 : 0) - alpha) * Math.min(1, dt * 6);
      mesh.visible = alpha > 0.01;
      mat.uniforms.uTime.value = t; mat.uniforms.uA.value = alpha;
      if (!mesh.visible) return;
      relay -= dt;
      if (relay > 0) return;
      relay = 0.1;
      const ls = lanes().slice(0, MAXL);
      const a = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3();
      for (let l = 0; l < MAXL; l++) {
        const L = ls[l];
        for (let i = 0; i <= SEG; i++) {
          const vi = (l * (SEG + 1) + i) * 2;
          if (!L) { pos.setXYZ(vi, 0, -999, 0); pos.setXYZ(vi + 1, 0, -999, 0); continue; }
          // Walk the polyline by arc length.
          const total = L.pts.reduce((s, p, j) => (j ? s + p.distanceTo(L.pts[j - 1]) : 0), 0) || 1;
          let want = (i / SEG) * total, j = 1;
          while (j < L.pts.length - 1 && want > L.pts[j].distanceTo(L.pts[j - 1])) { want -= L.pts[j].distanceTo(L.pts[j - 1]); j++; }
          const p0 = L.pts[j - 1], p1 = L.pts[j], seg = p0.distanceTo(p1) || 1;
          a.lerpVectors(p0, p1, Math.min(1, want / seg));
          d.copy(p1).sub(p0).setY(0).normalize(); side.set(-d.z, 0, d.x).multiplyScalar(0.45);
          const y = H(a.x, a.z) + 0.12;
          pos.setXYZ(vi, a.x - side.x, y, a.z - side.z); pos.setXYZ(vi + 1, a.x + side.x, y, a.z + side.z);
          uv.setXY(vi, (i / SEG) * total, 0); uv.setXY(vi + 1, (i / SEG) * total, 1);
          heat.setX(vi, L.heat); heat.setX(vi + 1, L.heat);
        }
      }
      pos.needsUpdate = uv.needsUpdate = heat.needsUpdate = true;
    },
  };
  return api;
}

export interface Mark { p: THREE.Vector3; c: THREE.Color; s: number; ring?: boolean; blink?: boolean }

export function createTopDown(scene: THREE.Scene) {
  const MAX = 128;
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
  const ring = new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", pos); geo.setAttribute("aCol", col); geo.setAttribute("aSize", size); geo.setAttribute("aRing", ring);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 500 }, uA: { value: 0 } },
    vertexShader: /* glsl */ `attribute vec3 aCol; attribute float aSize, aRing; uniform float uPx; varying vec3 vCol; varying float vRing;
      void main(){ vCol = aCol; vRing = aRing; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(5.0, aSize * uPx / max(0.1, -mv.z)); }`,
    fragmentShader: /* glsl */ `uniform float uA; varying vec3 vCol; varying float vRing;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
        float body = vRing > 0.5 ? (1.0 - smoothstep(0.0, 0.12, abs(r - 0.72))) + (1.0 - r) * 0.35 : 1.0 - smoothstep(0.6, 0.95, r);
        float rim = 1.0 - smoothstep(0.0, 0.1, abs(r - 0.92));
        gl_FragColor = vec4(mix(vec3(0.02), vCol, body) * uA, (body + rim * 0.8) * uA); }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 20; pts.visible = false;
  scene.add(pts);
  let k = 0;
  const camPos = new THREE.Vector3(), camQ = new THREE.Quaternion(), topPos = new THREE.Vector3(), topQ = new THREE.Quaternion(), look = new THREE.Matrix4();
  return {
    get k() { return k; },
    reset() { k = 0; pts.visible = false; },
    /** hold: Tab is down. Lerp the camera from its play pose to the lift; marks drawn while lifted. */
    update(dt: number, hold: boolean, camera: THREE.PerspectiveCamera, centre: THREE.Vector3, marks: () => Mark[], t: number, px: number) {
      k += ((hold ? 1 : 0) - k) * Math.min(1, dt * 4.5);
      if (k < 0.002) { k = 0; pts.visible = false; return false; }
      const e = k * k * (3 - 2 * k);
      camPos.copy(camera.position); camQ.copy(camera.quaternion);
      const cx = THREE.MathUtils.clamp(centre.x * 0.3, -40, 40), cz = THREE.MathUtils.clamp(centre.z * 0.3, -40, 40);
      topPos.set(cx, 255, cz + 75);
      look.lookAt(topPos, new THREE.Vector3(cx, 0, cz + 8), new THREE.Vector3(0, 1, 0));
      topQ.setFromRotationMatrix(look);
      camera.position.lerpVectors(camPos, topPos, e);
      camera.quaternion.slerpQuaternions(camQ, topQ, e);
      mat.uniforms.uA.value = THREE.MathUtils.smoothstep(k, 0.5, 1); mat.uniforms.uPx.value = px;
      pts.visible = k > 0.5;
      if (pts.visible) {
        const ms = marks().slice(0, MAX);
        for (let i = 0; i < MAX; i++) {
          const m = ms[i];
          if (!m) { size.setX(i, 0); pos.setXYZ(i, 0, -999, 0); continue; }
          const b = m.blink ? (Math.sin(t * 12) > 0 ? 1 : 0.35) : 1;
          pos.setXYZ(i, m.p.x, m.p.y + 2, m.p.z); col.setXYZ(i, m.c.r * b, m.c.g * b, m.c.b * b); size.setX(i, m.s); ring.setX(i, m.ring ? 1 : 0);
        }
        pos.needsUpdate = col.needsUpdate = size.needsUpdate = ring.needsUpdate = true;
      }
      return true;
    },
  };
}
