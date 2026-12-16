// The opening film (BRIEF §3; owner, 15 Dec: "Make sure that opening film has every[thing] to make it look really
// cinematic, ajire is not sleeping in an empty hut, everywhere is filled with household material for an african
// settings"). In-engine, no controls, inside Ajire's own hut (A0), lit by one clay oil lamp.
//   1 the eye: black; the eye opens, blurred then clear, on Griot leaning over him. "He's alive."
//   2 the hut: he wakes and rises (his own Arise clip); Griot tells what happened; he takes his gun from the bench.
//   3 the letter: at the door she calls him back and hands him Valin's letter (the one UI: it closes when read).
//   4 the box: under the bench ("the cabinet") he finds Valin's box; inside, her dagger, glyph-lit. He takes it.
//   5 the white cut: he pulls the door curtain; white light grows until it fills the screen. Cut: he stands outside.
// Skippable after the first view (hold Space). Everything here is placed once at boot and compiled then: the hut is a
// double-sided copy of A0's near level (the village draws only its outside), the props are Poly Haven CC0 models
// (tools/import_polyhaven.mjs), the mat and the curtain are Poly Haven CC0 cloth textures on flat cards, the lamp is
// the lamp-stands' flame (one program with theirs) and its light is the muzzle flash's point light (no new light).
import * as THREE from "three";
import { createCrow } from "../fx/crow";
import layout from "../world/layout.json";
import type { World } from "../world/world";
import type { Player } from "./player";
import { loadPlayerAssets } from "./player";
import { loadGlb } from "../fx/skingear";
import { createRetargeter } from "./retarget";
import { createFigure } from "../fx/figures";
import { createFlames } from "./lamps";
import { createDagger } from "../fx/dagger";
import { lineOf } from "./griot";
import { makePaintMaterial } from "../world/paint";

export interface FilmDeps {
  renderer: THREE.WebGLRenderer;
  world: World;
  camera: THREE.PerspectiveCamera;
  player: Player;
  H: (x: number, z: number) => number;
  light: THREE.PointLight;
  radio(dur: number): void;
  subtitles: () => boolean;
  /** Space held (skip) and a press that closes the letter. */
  keys: { skip(): boolean; read(): boolean };
  /** A sound cue (file if it exists, else the synthesized stand-in). */
  cue(id: string, o?: { gain?: number; pan?: number; rate?: number; fallback?: () => void }): void;
  /** A spoken line: plays its file and returns its length (0 if none yet). */
  voice(id: string): number;
  /** The length of a spoken line's file if it is loaded (0 if none). */
  voiceLen(id: string): number;
}

type V3 = THREE.Vector3;
const LETTER = "My son, I was a Line-Keeper. I fought my whole life to protect the Line. Now it is yours. Under the cabinet in this room is my box. Open it. Take what is inside. When you hold it, you become a Keeper.";

export async function createFilm(d: FilmDeps) {
  const { world, camera, player, H } = d;
  const home = world.village?.home;
  if (!home) return null;

  // ---- the hut's frame: C its centre on the floor, f toward the door, r to the right looking out ----
  const a0 = layout.buildings.find((b) => b.id === "A0")!;
  const C = new THREE.Vector3(a0.pos[0], 0, a0.pos[1]);
  // The floor: the highest ground inside the walls (owner, 16 Dec: the mat and the props sank into it), with an
  // earthen floor laid over it so nothing pokes through.
  let floor = H(C.x, C.z);
  for (let i = 0; i < 48; i++) { const a = i * 2.39996, rr = Math.sqrt((i + 0.5) / 48) * 3.6; floor = Math.max(floor, H(C.x + Math.cos(a) * rr, C.z + Math.sin(a) * rr)); }
  floor += 0.02;
  C.y = floor;
  const f = new THREE.Vector3(home.door.pos.x - C.x, 0, home.door.pos.z - C.z);
  const doorDist = f.length();
  f.normalize();
  const r = new THREE.Vector3(-f.z, 0, f.x);
  const R = Math.min(home.wallR, doorDist);
  /** A point in the hut: x to the right, y up from the floor, z toward the door (metres). */
  const L = (x: number, y: number, z: number): V3 => C.clone().addScaledVector(r, x).addScaledVector(f, z).setY(floor + y);
  /** A point by the wall: angle from the door (degrees, + to the right) and the fraction of the radius. */
  const W = (deg: number, k: number, y = 0): V3 => { const a = THREE.MathUtils.degToRad(deg); return L(Math.sin(a) * k * R, y, Math.cos(a) * k * R); };
  /** Yaw (about +Y) that turns an object's +Z toward the hut's centre from p. */
  const faceIn = (p: V3) => Math.atan2(C.x - p.x, C.z - p.z);
  const yawOf = (dir: V3) => Math.atan2(dir.x, dir.z);

  const group = new THREE.Group();
  group.name = "film";
  group.visible = false;
  world.scene.add(group);

  // ---- the hut, seen from inside ----
  const paint = makePaintMaterial(world.terrain.albedo);
  paint.side = THREE.DoubleSide;
  const hut = new THREE.Mesh(home.geometry, paint);
  hut.matrixAutoUpdate = false;
  hut.matrix.copy(home.matrix);
  hut.receiveShadow = true;
  group.add(hut);

  {
    const cv = document.createElement("canvas"); cv.width = cv.height = 256;
    const g = cv.getContext("2d")!; g.fillStyle = "#6e5038"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = 70 + Math.random() * 60; g.fillStyle = `rgba(${v + 30},${v},${v - 25},${0.08 + Math.random() * 0.14})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 3); }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(4, 4);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(R + 0.4, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }));
    fl.position.copy(C).setY(floor - 0.004); fl.receiveShadow = true; group.add(fl);
  }

  // ---- the household (Poly Haven CC0) ----
  const props: Record<string, THREE.Object3D> = {};
  const names = ["claypot", "terracotta", "basket", "basket2", "carving", "plate", "brasspot", "stool", "hearth", "firewood", "yam", "chest", "chestlid", "bench", "bowl2", "bowl"];
  const files = await Promise.all(names.map((n) => loadGlb(d.renderer, `./assets/props/${n}.glb`).catch(() => null)));
  names.forEach((n, i) => {
    const g = files[i];
    if (!g) { console.warn(`film: no ${n}.glb`); return; }
    let m: THREE.Mesh | null = null;
    g.scene.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh && (o.name === "lod0" || o.parent?.name === "lod0")) m = o as THREE.Mesh; });
    if (!m) g.scene.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh) m = o as THREE.Mesh; });
    if (!m) return;
    const mm = m as THREE.Mesh;
    mm.updateWorldMatrix(true, false);
    const one = new THREE.Mesh(mm.geometry, mm.material);
    one.applyMatrix4(mm.matrixWorld);
    one.castShadow = one.receiveShadow = true;
    const holder = new THREE.Group();
    holder.add(one);
    props[n] = holder;
  });
  const put = (n: string, p: V3, yaw: number, s = 1, extra?: (o: THREE.Object3D) => void) => {
    const src = props[n];
    if (!src) return null;
    const o = src.parent ? src.clone() : src;
    o.position.copy(p); o.rotation.set(0, yaw, 0); o.scale.setScalar(s);
    extra?.(o);
    // stand it on the floor by its lowest point (owner: things looked sunk into the ground)
    if (Math.abs(p.y - floor) < 0.05) { o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o); if (Number.isFinite(bb.min.y)) o.position.y += floor - bb.min.y + 0.003; }
    group.add(o);
    return o;
  };

  // The bench (the "cabinet" of Valin's letter) against the right wall, things on it, the box beneath.
  // bIn: from the bench into the room; bAx: along the wall. The bench's long side goes along the wall, read from its
  // geometry (the file's longer horizontal axis).
  const benchAt = W(122, 0.74);
  const bIn = new THREE.Vector3(C.x - benchAt.x, 0, C.z - benchAt.z).normalize(), bAx = new THREE.Vector3(-bIn.z, 0, bIn.x);
  const benchSize = (() => { const m = props.bench?.children[0] as THREE.Mesh | undefined; if (!m) return new THREE.Vector3(1.5, 0.6, 0.6); m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(m.scale); })();
  const benchYaw = benchSize.x >= benchSize.z ? Math.atan2(-bAx.z, bAx.x) : Math.atan2(bAx.x, bAx.z);
  const benchK = 1.25, benchDepth = Math.min(benchSize.x, benchSize.z) * benchK;
  put("bench", benchAt, benchYaw, benchK);
  const benchTop = (() => { const b = new THREE.Box3().setFromObject(props.bench ?? new THREE.Object3D()); return Number.isFinite(b.max.y) ? b.max.y - floor : 0.62; })();
  const onBench = (u: number, v = 0) => benchAt.clone().addScaledVector(bAx, u).addScaledVector(bIn, v).setY(floor + benchTop);
  const along = bAx;
  put("brasspot", onBench(-0.68), benchYaw + 0.4);
  put("bowl2", onBench(-0.34), benchYaw - 0.3);
  put("carving", onBench(-0.04, -0.06), yawOf(bAx) + 0.5, 0.9);
  const plateAt = onBench(0.4, 0.04);
  put("plate", plateAt, benchYaw + 0.1, 0.85);
  // The box under the bench (it slides out), the lid on its hinge at the back edge.
  const chestRest = benchAt.clone().setY(floor);
  const chestOut = chestRest.clone().addScaledVector(bIn, benchDepth / 2 + 0.3);
  const chestYaw = faceIn(benchAt);
  const chest = new THREE.Group();
  chest.position.copy(chestRest); chest.rotation.y = chestYaw;
  group.add(chest);
  if (props.chest) chest.add(props.chest);
  const hinge = new THREE.Group();
  // The hinge is the lid's own back-bottom edge, and the lid sits down on the base's rim (owner, 16 Dec: the lid
  // stood a little apart from the base when it opened).
  const HINGE = new THREE.Vector3(0, 0.42, -0.257);
  if (props.chest && props.chestlid) {
    const cb = new THREE.Box3().setFromObject(props.chest), lb = new THREE.Box3().setFromObject(props.chestlid);
    if (Number.isFinite(cb.max.y) && Number.isFinite(lb.min.y)) { props.chestlid.position.y += cb.max.y - lb.min.y - 0.002; HINGE.set(0, cb.max.y - 0.002, Math.max(lb.min.z, cb.min.z) + 0.01); }
  }
  hinge.position.copy(HINGE);
  chest.add(hinge);
  if (props.chestlid) { props.chestlid.position.sub(HINGE); hinge.add(props.chestlid); }
  chest.scale.setScalar(0.85);
  // Valin's dagger inside, glyph-lit.
  const vd = createDagger("leaf");
  vd.root.position.set(0, 0.28, 0.02); vd.root.rotation.set(0, Math.PI / 2, Math.PI / 2);
  vd.root.scale.setScalar(0.8);
  chest.add(vd.root);
  const boxInner = props.chest ? new THREE.Box3().setFromObject(props.chest) : null;
  if (boxInner && Number.isFinite(boxInner.min.y)) vd.root.position.set(0, boxInner.min.y + (boxInner.max.y - boxInner.min.y) * 0.55, (boxInner.min.z + boxInner.max.z) / 2);

  // His gun on the plate.
  const gun = player.pistol.clone(true);
  gun.scale.setScalar(1); // in his hand it carries the armature's scale; on the plate, its own size
  gun.position.copy(plateAt).setY(plateAt.y + 0.03); gun.rotation.set(Math.PI / 2, 0, benchYaw + 0.6);
  gun.visible = true;
  group.add(gun);

  // Water pots by the door, baskets and yams down the left wall, the cold hearth, firewood, Griot's stool.
  put("claypot", W(-38, 0.8), 0.3);
  put("claypot", W(-50, 0.84), 1.7, 0.82);
  put("terracotta", W(-44, 0.64), 0.9);
  put("basket2", W(-78, 0.8), faceIn(W(-78, 0.8)));
  put("basket", W(-95, 0.8), 0.4);
  for (let i = 0; i < 5; i++) put("yam", W(-88 + i * 4, 0.62 + (i % 2) * 0.06, 0.02), i * 1.3, 0.9 + (i % 3) * 0.12, (o) => { o.rotation.z = Math.PI / 2; });
  put("bowl", W(-62, 0.7), 0);
  put("hearth", L(0.55, 0, 0.35), 0.4, 0.95);
  put("firewood", W(78, 0.82), faceIn(W(78, 0.82)) + Math.PI / 2, 0.85);
  const stoolAt = W(-150, 0.25);
  put("stool", stoolAt, faceIn(stoolAt) + 0.4);

  // The sleeping mat (Poly Haven "Tatami Mat Borderless", CC0, on a card), dyed bands painted at its ends.
  const texL = new THREE.TextureLoader();
  const matTex = texL.load("./assets/props/tex/mat.jpg"); matTex.colorSpace = THREE.SRGBColorSpace; matTex.wrapS = matTex.wrapT = THREE.RepeatWrapping; matTex.repeat.set(1, 2);
  const matMat = new THREE.MeshStandardMaterial({ map: matTex, color: "#d9b27a", roughness: 0.95 });
  matMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { float v = vMapUv.y * 0.5; float b = step(0.06, v) * step(v, 0.1) + step(0.9, v) * step(v, 0.94);
        float b2 = step(0.12, v) * step(v, 0.13) + step(0.87, v) * step(v, 0.88);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.06, 0.04), b * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.03, 0.03), b2 * 0.9); }`);
  };
  matMat.customProgramCacheKey = () => "film-mat";
  const matAt = W(-128, 0.48);
  const matYaw = faceIn(matAt) + Math.PI / 2; // lying across the radius, along the wall
  const mat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.035, 2.0), matMat);
  mat.position.copy(matAt).setY(floor + 0.018); mat.rotation.y = matYaw; mat.receiveShadow = true;
  group.add(mat);
  const matAxis = new THREE.Vector3(Math.sin(matYaw), 0, Math.cos(matYaw)); // head end at +matAxis

  // The clay oil lamp: a small bowl with a flame beyond Griot as he first sees her (she is lit from behind); the point
  // light sits in the flame.
  const besideMat0 = new THREE.Vector3(C.x - matAt.x, 0, C.z - matAt.z).normalize();
  const headEnd = matAxis.clone().negate(); // owner, 16 Dec: he lies the other way round (head at this end)
  const head0 = matAt.clone().addScaledVector(headEnd, 0.78), kneel0 = matAt.clone().addScaledVector(headEnd, 0.42).addScaledVector(besideMat0, 0.62);
  const lampAt = kneel0.clone().addScaledVector(kneel0.clone().sub(head0).setY(0).normalize(), 0.8).setY(floor);
  put("terracotta", lampAt, 0, 0.42);
  const flames = createFlames(1);
  const flameAt = lampAt.clone().setY(floor + 0.15);
  flames.place(0, flameAt, 0.2);
  group.add(flames.mesh);

  // The door curtain (Poly Haven "Hessian 380", CC0, on a card that sways and is pulled aside) and the day behind it.
  const dW = home.door.width + 0.25, dH = home.door.height + 0.1;
  const curTex = texL.load("./assets/props/tex/curtain.jpg"); curTex.colorSpace = THREE.SRGBColorSpace; curTex.wrapS = curTex.wrapT = THREE.RepeatWrapping; curTex.repeat.set(1.2, 2);
  const curU = { uOpen: { value: 0 }, uT: { value: 0 }, uDay: { value: 0.25 } };
  const curMat = new THREE.MeshStandardMaterial({ map: curTex, color: "#b07a4a", roughness: 0.95, side: THREE.DoubleSide });
  curMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, curU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uOpen, uT;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { float e = position.x + ${(dW / 2).toFixed(3)}; // from the left edge
          float hang = 1.0 - (position.y + ${(dH / 2).toFixed(3)}) / ${dH.toFixed(3)}; // 0 at the rod, 1 at the hem
          transformed.x = -${(dW / 2).toFixed(3)} + e * mix(1.0, 0.16, uOpen);
          transformed.z += sin(e * 18.0) * 0.035 * uOpen + sin(uT * 1.3 + e * 3.0) * 0.012 * hang;
          transformed.x += sin(uT * 0.9 + position.y * 2.0) * 0.01 * hang; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDay;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.86, 0.66) * diffuseColor.rgb * uDay;");
  };
  curMat.customProgramCacheKey = () => "film-curtain";
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(dW, dH, 16, 8), curMat);
  const doorIn = home.door.pos.clone().addScaledVector(f, -0.22);
  curtain.position.copy(doorIn).setY(floor + home.door.bottom + dH / 2 - 0.05);
  curtain.rotation.y = yawOf(f);
  group.add(curtain);
  const dayU = { uK: { value: 0.3 } };
  const day = new THREE.Mesh(new THREE.PlaneGeometry(dW + 0.6, dH + 0.5), new THREE.ShaderMaterial({
    uniforms: dayU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float uK; varying vec2 vUv; void main(){ vec2 q = abs(vUv - 0.5) * 2.0; float m = (1.0 - smoothstep(0.55, 1.0, q.x)) * (1.0 - smoothstep(0.6, 1.0, q.y)); gl_FragColor = vec4(vec3(1.0, 0.94, 0.84) * uK * m, 1.0); }",
  }));
  day.position.copy(home.door.pos).addScaledVector(f, 0.05).setY(curtain.position.y);
  day.rotation.y = yawOf(f) + Math.PI;
  group.add(day);

  // ---- Griot: the mannequin in her painted wrapper and head-tie, from the library's clips ----
  const [man, u1] = await Promise.all([loadGlb(d.renderer, "./assets/chars/mannequin.glb"), loadGlb(d.renderer, "./assets/anim/ual1.glb")]);
  const rtG = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
  const gClips = new Map<string, THREE.AnimationClip>();
  for (const n of ["Fixing_Kneeling", "Idle_Talking_Loop", "Idle_Loop", "Interact", "Walk_Loop"]) { const c = rtG.clip(n); if (c) gClips.set(n, c); }
  const griot = await createFigure(d.renderer, gClips, "griot");
  griot.root.visible = true;
  group.add(griot.root);
  const gMats: THREE.MeshStandardMaterial[] = [];
  griot.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial && !gMats.includes(m)) gMats.push(m); });
  let gAct: THREE.AnimationAction | null = null;
  const gPlay = (n: string, fade = 0.4, once = false, speed = 1) => {
    const c = gClips.get(n); if (!c) return;
    const a = griot.mixer.clipAction(c);
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.timeScale = speed;
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.play();
    if (gAct && gAct !== a) { if (fade > 0) gAct.crossFadeTo(a, fade, false); else gAct.stop(); }
    gAct = a;
  };

  // ---- Ajire's clips: his own Arise (off the mat); the library's relaxed idles and walk (owner, 16 Dec: no alert
  // stance in the hut), his hands (pick up, take, kneel at the box) ----
  const { rt, gltf: ajG } = await loadPlayerAssets(d.renderer);
  // Waking: the library's "LayToIdle" (on his back → sits up → stands), held while he sits (owner, 16 Dec: he sits
  // up first, then she tells him who she is). His own Arise is the fallback.
  const u2 = await loadGlb(d.renderer, "./assets/anim/ual2.glb");
  const lay = createRetargeter(u2.scene, "ue", u2.animations, ajG.scene, "mixamo").clip("LayToIdle");
  const A = {
    arise: lay ?? player.ownClip("Arise"), idle: rt.clip("Idle_Loop") ?? player.ownClip("Idle"), talk: rt.clip("Idle_Talking_Loop"),
    walk: rt.clip("Walk_Loop") ?? player.ownClip("Walking"), pickup: rt.clip("PickUp_Table"), interact: rt.clip("Interact"), kneel: rt.clip("Fixing_Kneeling"),
  };

  // ---- Griot's change (owner: "a very cool VFX transformation with some lights, like cinematic superhero films"):
  // a gold shell of light swells round her, glyph sparks spiral up, a flash, and she is a bird of light that settles
  // on his right shoulder. (The bird's model, from Meshy, replaces the light-bird in the character pass.) Effects only. ----
  const shellU = { uK: { value: 0 }, uT: { value: 0 } };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 18), new THREE.ShaderMaterial({
    uniforms: shellU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 w = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w; }",
    fragmentShader: `uniform float uK, uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float fr = pow(1.0 - abs(dot(vN, vV)), 2.2);
        float bands = 0.5 + 0.5 * sin(vP.y * 22.0 - uT * 9.0);
        float glyph = step(0.86, fract(atan(vP.z, vP.x) * 3.8197 + vP.y * 2.0 + uT * 0.6)) * step(0.4, bands);
        vec3 c = mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.9, 0.6), fr) * (fr * 1.6 + glyph * 0.9) * uK;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  shell.visible = false; group.add(shell);
  const SPARKS = 90;
  const spGeo = new THREE.BufferGeometry();
  const spSeed = new Float32Array(SPARKS * 3);
  for (let i = 0; i < SPARKS; i++) { spSeed[i * 3] = Math.random() * 6.283; spSeed[i * 3 + 1] = Math.random(); spSeed[i * 3 + 2] = 0.35 + Math.random() * 0.5; }
  spGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
  spGeo.setAttribute("seed", new THREE.BufferAttribute(spSeed, 3));
  const spU = { uK: { value: 0 }, uT: { value: 0 }, uPx: { value: 600 } };
  const sparks = new THREE.Points(spGeo, new THREE.ShaderMaterial({
    uniforms: spU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 seed; uniform float uK, uT, uPx; varying float vA;
      void main(){ float h = fract(seed.y + uT * (0.25 + seed.z * 0.35)); float a = seed.x + uT * (1.4 + seed.z) + h * 4.0;
        float r = seed.z * (1.0 - h * 0.6);
        vec3 p = vec3(cos(a) * r, h * 2.1, sin(a) * r);
        vec4 w = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * w;
        vA = uK * (1.0 - h) * smoothstep(0.0, 0.1, h); gl_PointSize = uPx * 0.018 * (0.6 + seed.z) / -w.z; }`,
    fragmentShader: "varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float m = smoothstep(0.5, 0.0, length(q)); gl_FragColor = vec4(vec3(1.0, 0.72, 0.3) * m * vA * 2.2, 1.0); }",
  }));
  sparks.frustumCulled = false; sparks.visible = false; group.add(sparks);
  const birdTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,248,220,1)"); gr.addColorStop(0.25, "rgba(255,200,110,.75)"); gr.addColorStop(1, "rgba(255,150,40,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const bird = new THREE.Sprite(new THREE.SpriteMaterial({ map: birdTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  bird.scale.setScalar(0.32); bird.visible = false; group.add(bird);
  // Owner, 16 Dec: she becomes the crow inside the hut and flies there, wings beating (the light is her halo).
  const crowF = createCrow(d.renderer, 0.5); crowF.root.visible = false; group.add(crowF.root);

  // ---- Valin's letter as a thing: folded paper, sealed with a cord; Griot carries it, Ajire takes it ----
  const paperCv = document.createElement("canvas"); paperCv.width = 128; paperCv.height = 96;
  { const g = paperCv.getContext("2d")!; g.fillStyle = "#e6d3a8"; g.fillRect(0, 0, 128, 96); g.strokeStyle = "rgba(120,80,40,.35)"; g.beginPath(); g.moveTo(0, 48); g.lineTo(128, 48); g.stroke();
    for (let i = 0; i < 9; i++) { g.fillStyle = "rgba(70,45,20,.35)"; g.fillRect(14, 10 + i * 9 + (i > 4 ? 6 : 0), 60 + Math.random() * 40, 1.5); }
    g.fillStyle = "#7a2416"; g.fillRect(58, 0, 10, 96); }
  const paperTx = new THREE.CanvasTexture(paperCv); paperTx.colorSpace = THREE.SRGBColorSpace;
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.006, 0.15), new THREE.MeshStandardMaterial({ map: paperTx, roughness: 0.9, emissive: "#f4e2b8", emissiveIntensity: 0.25 }));
  paper.castShadow = true; paper.visible = false; group.add(paper);
  let paperIn: "griot" | "ajire" | null = null;
  const handAt = new THREE.Vector3(), handQ = new THREE.Quaternion();
  const holdPaper = () => {
    if (!paperIn) { paper.visible = false; return; }
    const b = paperIn === "griot" ? (griot.bones.hand_r ?? griot.bones.Hand_R ?? griot.bones.RightHand) : player.bones.mixamorigRightHand;
    if (!b) { paper.visible = false; return; }
    b.getWorldPosition(handAt); b.getWorldQuaternion(handQ);
    paper.visible = true; paper.quaternion.copy(handQ);
    paper.position.copy(handAt).add(new THREE.Vector3(0, -0.03, 0.06).applyQuaternion(handQ));
  };

  // ---- the screen: eyelids, letterbox, subtitles, the letter, white, skip ----
  const ui = document.createElement("div");
  ui.id = "film";
  ui.innerHTML = `<style>
    #film{position:fixed;inset:0;z-index:40;pointer-events:none;font-family:Georgia,"Times New Roman",serif;display:none}
    #film.on{display:block}
    #film .lid{position:absolute;inset:0;background:#000}
    #film .bar{position:absolute;left:0;right:0;height:7vh;background:#000}
    #film .bar.t{top:0} #film .bar.b{bottom:0}
    #film .sub{position:absolute;left:0;right:0;bottom:8.6vh;text-align:center;color:#f3ead8;font-size:clamp(16px,1.6vw,22px);line-height:1.4;text-shadow:0 1px 3px #000,0 0 12px #000;padding:0 14vw;opacity:0;transition:opacity .35s}
    #film .sub small{display:block;font:600 11px/1.7 ui-sans-serif,system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#e2b366}
    #film .sub.valin small{color:#9fd0ff}
    #film .white{position:absolute;inset:0;background:#fffaf0;opacity:0}
    #film .skip{position:absolute;right:2.2vw;top:9vh;pointer-events:auto;cursor:pointer;font:600 12px ui-sans-serif,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;
      color:#efe4cf;background:rgba(0,0,0,.45);border:1px solid rgba(226,179,102,.6);padding:9px 14px;opacity:.85}
    #film .skip:hover{opacity:1;border-color:#e2b366}
    #film .skip i{display:inline-block;height:2px;width:0;background:#e2b366;vertical-align:middle;margin-left:8px}
    #film .letter{position:absolute;left:50%;top:47%;width:min(580px,82vw);padding:38px 46px 30px;transform-origin:50% 0%;
      background:radial-gradient(120% 90% at 50% 40%,#efe0bf 0%,#e2cca0 60%,#c9ad7c 100%);color:#3a2614;box-shadow:0 18px 60px #000c,inset 0 0 60px #8a5a2a55;
      border-radius:3px;opacity:0;transform:translate(-50%,-50%) perspective(900px) rotateX(78deg) scaleY(.2);transition:opacity .5s,transform 1.4s cubic-bezier(.2,.8,.2,1);pointer-events:auto}
    #film .letter.on{opacity:1;transform:translate(-50%,-50%) perspective(900px) rotateX(0) scaleY(1)}
    #film .letter:before{content:"";position:absolute;left:0;right:0;top:50%;height:1px;background:linear-gradient(90deg,transparent,#8a5a2a55,transparent)}
    #film .letter h3{margin:0 0 14px;font:600 12px ui-sans-serif,system-ui,sans-serif;letter-spacing:.26em;text-transform:uppercase;color:#7a4a1c}
    #film .letter p{margin:0;font-size:clamp(17px,1.6vw,21px);line-height:1.6;font-style:italic}
    #film .letter .sig{margin-top:16px;text-align:right;font-style:normal;font-size:15px;color:#6a3d16}
    #film .letter .close{margin-top:22px;font:600 11px ui-sans-serif,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#7a5a3a;text-align:center;opacity:0;transition:opacity .6s}
    #film .letter .close.on{opacity:1}
  </style>
  <div class="lid"></div><div class="bar t"></div><div class="bar b"></div><div class="sub"><small></small><span></span></div>
  <div class="letter"><h3>Valin's letter</h3><p>${LETTER}</p><div class="sig">Valin</div><div class="close">Press <b>E</b> to continue</div></div>
  <div class="white"></div><div class="skip">Skip ▸ <span style="opacity:.7">(hold Space)</span><i></i></div>`;
  document.body.appendChild(ui);
  const $ = (c: string) => ui.querySelector(c) as HTMLElement;
  const lid = $(".lid"), sub = $(".sub"), white = $(".white"), letter = $(".letter"), letterClose = $(".letter .close"), skipEl = $(".skip"), skipBar = $(".skip i");
  let letterRead = false, skipClicked = false;
  letter.addEventListener("click", () => { if (letterClose.classList.contains("on")) letterRead = true; });
  skipEl.addEventListener("click", () => { skipClicked = true; });
  const eyes = (open: number, blur: number) => {
    // Two lids: an ellipse that opens from a slit, its edge soft; the blur clears as he focuses.
    if (open >= 0.999 && blur < 0.05) { lid.style.display = "none"; return; }
    lid.style.display = "block";
    const h = Math.max(0.001, open) * 85;
    lid.style.background = open <= 0.001 ? "#000" : `radial-gradient(ellipse 125% ${h}% at 50% 50%, transparent 58%, rgba(0,0,0,.96) 92%)`;
    const b = `blur(${blur.toFixed(1)}px)`;
    lid.style.backdropFilter = b; (lid.style as unknown as Record<string, string>).webkitBackdropFilter = b;
  };
  let subT = 0;
  /** How long a line holds the screen: its voice file, else a calm reading pace. */
  const lineDur = (id: string) => { const v = d.voiceLen(id); const l = lineOf(id); return v > 0 ? v + 0.05 : l ? Math.max(1.8, 1.0 + l.text.length * 0.065) : 0; };
  const say = (id: string) => {
    const l = lineOf(id); if (!l) return;
    const v = d.voice(id);
    subT = v > 0 ? v + 0.2 : lineDur(id);
    if (d.subtitles()) { sub.querySelector("small")!.textContent = l.who; sub.querySelector("span")!.textContent = l.text; sub.classList.toggle("valin", l.who === "Valin"); sub.style.opacity = "1"; }
    if (v <= 0 && l.who === "Griot") d.radio(subT * 0.85);
  };

  // ---- footsteps: read from the feet themselves, so every sound lands on a plant ----
  const footY = { al: 9, ar: 9, gl: 9, gr: 9 }, footV = { al: 0, ar: 0, gl: 0, gr: 0 };
  const fp = new THREE.Vector3();
  const stepFoot = (key: keyof typeof footY, b: THREE.Object3D | undefined, moving: boolean, gain: number) => {
    if (!b) return;
    b.getWorldPosition(fp); const y = fp.y - floor;
    const v = y - footY[key];
    if (moving && footV[key] < -0.0015 && v >= -0.0004 && y < 0.16) d.cue("step", { gain: gain * (0.85 + Math.random() * 0.3), rate: 0.92 + Math.random() * 0.16, fallback: () => d.cue("_tap") });
    footV[key] = v; footY[key] = y;
  };

  // ---- places ----
  const eyeH = 0.2;
  const ajLie = matAt.clone(); // where his body lies (hips over the mat's middle)
  const head = matAt.clone().addScaledVector(headEnd, 0.78).setY(floor + eyeH);
  const besideMat = new THREE.Vector3(C.x - matAt.x, 0, C.z - matAt.z).normalize(); // from the mat toward the room
  const griotKneel = matAt.clone().addScaledVector(headEnd, 0.42).addScaledVector(besideMat, 0.62);
  const griotStand = griotKneel.clone().addScaledVector(besideMat, 0.75); // she rises and steps back to face him
  const benchFront = benchAt.clone().addScaledVector(bIn, benchDepth / 2 + 0.42).addScaledVector(bAx, 0.4); // before the plate
  const kneelAt = chestOut.clone().addScaledVector(bIn, 0.62); // the box between him and the bench
  const headOf = new THREE.Vector3();
  const ajHead = () => { const b = player.bones.mixamorigHead; if (b) b.getWorldPosition(headOf); else headOf.copy(player.root.position).setY(floor + 1.6); return headOf; };
  const shoulderOf = new THREE.Vector3();
  const ajShoulder = () => { const b = player.bones.mixamorigRightShoulder; if (b) b.getWorldPosition(shoulderOf); else shoulderOf.copy(player.root.position).setY(floor + 1.45); return shoulderOf; };
  const doorStop = home.door.pos.clone().addScaledVector(f, -1.25).setY(floor);
  const curtainFront = home.door.pos.clone().addScaledVector(f, -0.62).setY(floor);
  const gHead = new THREE.Vector3();
  const griotHead = () => { const b = griot.bones.head ?? griot.bones.Head; if (b) b.getWorldPosition(gHead); else gHead.copy(griot.root.position).setY(floor + 1.55); return gHead; };
  const up = (p: V3, y: number) => p.clone().setY(floor + y);
  /** Keep a camera spot inside the hut's walls. */
  const inside = (p: V3, k = 0.86) => { const v = p.clone().sub(C).setY(0); const L2 = v.length(); if (L2 > R * k) v.multiplyScalar((R * k) / L2); return C.clone().add(v).setY(p.y); };

  // ---- the timeline: built at start, step after step, each as long as its line (voice file or reading pace) ----
  type Shot = { t: number; d: number; p0: V3; l0: V3; p1: V3; l1: V3; fov: number; look?: () => V3 };
  const shots: Shot[] = [];
  const beats: Array<[number, () => void]> = [];
  let LETTER_T = 0, END = 0;
  let walkFrom: V3 | null = null, walkTo: V3 | null = null, walkT0 = 0, walkDur = 1, faceTo: number | null = null;
  let walkG: { from: V3; to: V3; t0: number; dur: number } | null = null;
  let boxSlide: { t0: number; dur: number; from: number; to: number } | null = null;
  let lidOpen: { t0: number; dur: number; from: number; to: number } | null = null;
  let pull: { t0: number; dur: number } | null = null;
  let change: { t0: number } | null = null;
  let riseAt = 1e9;
  // 0 lying, 1 sitting up, 2 held sitting, 3 standing up, 4 on his feet
  const hipAt = new THREE.Vector3();
  let sitPhase = 0, sitClip = 0, standAt = 0, gStanding = false, ajBusy = false;
  const gesture = (who: string | undefined, on: boolean) => {
    if (who === "Griot") {
      if (!gStanding || (walkG && k01(T, walkG.t0, walkG.dur) < 1) || gAct?.getClip() === gClips.get("Interact") && on === false) return;
      gPlay(on ? "Idle_Talking_Loop" : "Idle_Loop", 0.35);
    } else if (who === "Ajire") {
      if (sitPhase < 4 || walkFrom || ajBusy) return;
      const c = on ? A.talk : A.idle; if (c) player.cine(c, { fade: 0.35 });
    }
  };
  const CH_GLOW = 0.9; // seconds she glows before the burst
  const build = () => {
    shots.length = 0; beats.length = 0;
    const at = (t: number, fn: () => void) => beats.push([t, fn]);
    const shot = (t: number, dur: number, p0: V3, l0: V3, p1: V3, l1: V3, fov = 40, look?: () => V3) => shots.push({ t, d: dur, p0, l0, p1, l1, fov, look });
    const walk = (t: number, from: () => V3, to: V3, dur: number) => at(t, () => { walkFrom = from().clone(); walkTo = to.clone(); walkT0 = t; walkDur = dur; if (A.walk) player.cine(A.walk, { fade: 0.3, speed: 1 }); });
    let tc = 0;
    const line = (id: string, gap = 0.15) => { const t = tc; at(t, () => say(id)); tc += lineDur(id) + gap; return t; };
    /** A spoken line with its gesture: the speaker talks with the body, the listener stays still. */
    const talk = (id: string, gap = 0.15) => { const who = lineOf(id)?.who, t = tc, dl = lineDur(id); at(t, () => gesture(who, true)); at(t + dl - 0.15, () => gesture(who, false)); return line(id, gap); };
    /** A walk's length at a natural pace (1.35 m/s). */
    const wd = (a: V3, b: V3) => Math.max(1.0, a.distanceTo(b) / 1.35);

    // 1 · the eye (0–12 s): black; the room's sound first; a breath; his eyes open on Griot kneeling over him.
    shot(0, 13, head.clone(), up(griotKneel, 1.05), head.clone().setY(floor + eyeH + 0.03), up(griotKneel, 1.12), 30, griotHead);
    at(0, () => { griot.root.position.copy(griotKneel); griot.root.rotation.y = yawOf(head.clone().sub(griotKneel)); gPlay("Fixing_Kneeling", 0); d.cue("room", { gain: 0.8 }); });
    at(0.6, () => d.cue("breath", { gain: 0.7 }));
    at(2.2, () => d.cue("heartbeat", { gain: 0.8 }));
    at(4.4, () => { say("film-gasp"); d.cue("gasp", { gain: 1 }); });
    // Owner, 16 Dec: the talk flows (no waits between lines), the speaker moves and the listener keeps still,
    // everything at its natural speed. He sits up first; she tells him who she is; they stand once, together.
    tc = 6.0; talk("film-alive", 0.1);
    const sitT = tc; riseAt = sitT;
    at(sitT, () => { if (A.arise) player.cine(A.arise, { fade: 0, loop: false, speed: 1 }); sitPhase = 1; d.cue("cloth", { gain: 0.7 }); });
    at(sitT + 0.35, () => d.cue("cloth", { gain: 0.45, rate: 1.1 }));
    // 2 · side-on to the two of them, from the side of the room that has space, so neither hides the other.
    const pairDir = griotStand.clone().sub(ajLie).setY(0).normalize(), pairSide = new THREE.Vector3(-pairDir.z, 0, pairDir.x);
    const pairMid = ajLie.clone().lerp(griotStand, 0.45);
    const sideA = pairMid.clone().addScaledVector(pairSide, 2.3), sideB = pairMid.clone().addScaledVector(pairSide, -2.3);
    const wideAt = inside(sideA.distanceTo(C) < sideB.distanceTo(C) ? sideA : sideB);
    tc = sitT + 1.5;
    shot(sitT + 0.4, 30, up(wideAt, 0.95), up(pairMid, 0.6), up(inside(wideAt.clone().lerp(pairMid, 0.12)), 1.0), up(pairMid, 0.7), 40);
    talk("film-where", 0.12);
    talk("film-home", 0.12);
    talk("film-howlong", 0.12);
    talk("film-twenty", 0.15);
    // they rise together, once: he gets to his feet; she rises from her knees and steps back to face him
    const standT = tc;
    at(standT, () => { sitPhase = 3; standAt = T; player.cineSpeed(1); gPlay("Idle_Loop", 1.2); d.cue("cloth", { gain: 0.6 }); });
    at(standT + 1.1, () => { walkG = { from: griotKneel.clone(), to: griotStand.clone(), t0: standT + 1.1, dur: 0.9 }; gStanding = true; });
    const standCam = inside(wideAt.clone().addScaledVector(pairSide.clone().multiplyScalar(wideAt.distanceTo(sideA) < 0.01 ? 1 : -1), 0.4));
    shot(standT, 3.2, up(wideAt, 1.0), up(pairMid, 0.8), up(standCam, 1.45), up(pairMid, 1.3), 44);
    tc = standT + 1.4;
    // 3 · eye to eye: she tells him everything (over his shoulder onto her; the two of them; onto him).
    const toG = griotStand.clone().sub(ajLie).setY(0).normalize(), sideG = new THREE.Vector3(-toG.z, 0, toG.x);
    const otsOnG = ajLie.clone().addScaledVector(toG, -0.8).addScaledVector(sideG, 0.42);
    const mid = ajLie.clone().lerp(griotStand, 0.5);
    shot(tc, lineDur("film-valin") + 0.2, up(otsOnG, 1.62), up(griotStand, 1.4), up(otsOnG.clone().addScaledVector(toG, 0.25), 1.6), up(griotStand, 1.45), 34, griotHead);
    talk("film-valin", 0.12);
    shot(tc, lineDur("film-broken") + 0.2, up(mid.clone().addScaledVector(sideG, 2.2), 1.5), up(mid, 1.35), up(mid.clone().addScaledVector(sideG, 1.7), 1.5), up(mid, 1.4), 38);
    talk("film-broken", 0.12);
    shot(tc, lineDur("film-me") + 0.2, up(ajLie.clone().addScaledVector(toG, 1.05).addScaledVector(sideG, 0.2), 1.6), up(ajLie, 1.55), up(ajLie.clone().addScaledVector(toG, 0.95).addScaledVector(sideG, 0.18), 1.6), up(ajLie, 1.58), 28, ajHead);
    talk("film-me", 0.12);
    shot(tc, lineDur("film-yes") + 0.2, up(otsOnG, 1.62), up(griotStand, 1.4), up(otsOnG.clone().addScaledVector(toG, 0.15), 1.6), up(griotStand, 1.45), 32, griotHead);
    talk("film-yes", 0.1);
    shot(tc, lineDur("film-teach") + 0.2, up(mid.clone().addScaledVector(sideG, 2.3), 1.5), up(mid, 1.3), up(mid.clone().addScaledVector(sideG, 1.9), 1.48), up(mid, 1.35), 36);
    talk("film-teach", 0.12);
    talk("film-hands", 0.1);
    // she points him to the bench (one gesture), and he goes
    at(tc, () => gPlay("Interact", 0.3, true));
    line("film-gear", 0.05);
    // 4 · his things: to the bench; he picks up his gun and slings it on his back at once (owner, 16 Dec).
    const gearT = tc, gearDur = wd(ajLie, benchFront);
    walk(gearT, () => player.root.position, benchFront, gearDur);
    at(gearT + 0.8, () => gPlay("Idle_Loop", 0.5));
    shot(gearT, gearDur + 0.2, up(ajLie.clone().lerp(benchFront, -0.25), 1.6), up(benchFront, 0.9), up(ajLie.clone().lerp(benchFront, -0.1), 1.6), up(benchFront, 1.0), 40, ajHead);
    const pickT = gearT + gearDur + 0.15;
    at(pickT, () => { ajBusy = true; faceTo = yawOf(benchAt.clone().sub(benchFront)); if (A.pickup) player.cine(A.pickup, { fade: 0.25, loop: false, speed: 1 }); });
    const pickCam = benchAt.clone().addScaledVector(bIn, benchDepth / 2 + 0.55).addScaledVector(bAx, 1.75);
    shot(pickT, 2.0, up(pickCam, 1.25), up(plateAt.clone().addScaledVector(bIn, 0.25), 0.95), up(pickCam.clone().addScaledVector(bAx, -0.2), 1.2), up(plateAt.clone().addScaledVector(bIn, 0.25), 1.0), 32);
    at(pickT + 0.55, () => { gun.visible = false; player.carry({ pistol: true }); d.cue("gun", { gain: 0.9, fallback: () => d.cue("_click") }); });
    at(pickT + 1.25, () => { player.carry({ slung: true }); d.cue("cloth", { gain: 0.7, rate: 1.2 }); });
    at(pickT + 1.45, () => { ajBusy = false; if (A.idle) player.cine(A.idle, { fade: 0.35 }); });
    // 5 · toward the door; "Wait." She brings the letter; he reaches out and takes it; "Open it"; Valin's voice.
    const doorT = pickT + 1.6, doorDur = wd(benchFront, doorStop);
    walk(doorT, () => player.root.position, doorStop, doorDur);
    const dDir = doorStop.clone().sub(benchFront).setY(0).normalize(), dSide = new THREE.Vector3(-dDir.z, 0, dDir.x);
    const awayG = dSide.dot(griotStand.clone().sub(benchFront)) > 0 ? -1 : 1;
    shot(doorT, doorDur + 0.3, up(benchFront.clone().addScaledVector(dDir, -1.2).addScaledVector(dSide, 0.5 * awayG), 1.7), up(doorStop, 1.2), up(doorStop.clone().addScaledVector(dDir, -2.0).addScaledVector(dSide, 0.55 * awayG), 1.65), up(home.door.pos, 1.3), 42, ajHead);
    tc = doorT + doorDur * 0.75; line("film-wait", 0.05);
    at(doorT + doorDur + 0.05, () => { faceTo = yawOf(griot.root.position.clone().sub(doorStop)); });
    const side2 = new THREE.Vector3().subVectors(griotStand, doorStop).normalize(), perp = new THREE.Vector3(-side2.z, 0, side2.x);
    const handT = Math.max(tc - 1.6, doorT + doorDur), gTo = doorStop.clone().addScaledVector(side2, 0.62), gDur = wd(griotStand, gTo);
    const mid2 = doorStop.clone().lerp(griotStand, 0.35);
    at(handT, () => { paperIn = "griot"; walkG = { from: griot.root.position.clone(), to: gTo.clone(), t0: handT, dur: gDur }; });
    const giveT = handT + gDur + 0.05;
    shot(handT, giveT + 3.2 - handT, up(mid2.clone().addScaledVector(perp, 2.0), 1.45), up(mid2, 1.2), up(mid2.clone().addScaledVector(perp, 1.35), 1.35), up(mid2, 1.1), 34);
    // both hands go out together; the paper changes hands at the top of the reach
    at(giveT, () => { gPlay("Interact", 0.25, true); ajBusy = true; if (A.interact) player.cine(A.interact, { fade: 0.25, loop: false, speed: 1 }); });
    at(giveT + 0.75, () => { paperIn = "ajire"; d.cue("paper", { gain: 0.8 }); });
    tc = giveT + 1.0; talk("film-open", 0.05);
    LETTER_T = Math.max(tc, giveT + 1.9);
    at(LETTER_T, () => { paperIn = null; letter.classList.add("on"); letterClose.classList.add("on"); d.cue("unfold", { gain: 0.9, fallback: () => d.cue("_paper") }); holding = true; letterOpenedAt = clock; letterVoice = 0; });
    at(LETTER_T + 0.01, () => { ajBusy = false; if (A.idle) player.cine(A.idle, { fade: 0.5 }); gPlay("Idle_Loop", 0.5); });
    // 6 · the box (after the letter): he kneels, slides it out, the lid rises on the glowing blade lying flat; his
    // hand reaches in and takes it; the lid closes, the box goes back; he stands.
    tc = LETTER_T + 0.3;
    const boxT = tc, boxDur = wd(doorStop, kneelAt);
    at(boxT, () => { walkG = { from: griot.root.position.clone(), to: griotStand.clone().addScaledVector(toG, 0.4), t0: boxT, dur: wd(gTo, griotStand) }; });
    walk(boxT, () => player.root.position, kneelAt, boxDur);
    shot(boxT, boxDur + 0.2, up(mid2.clone().addScaledVector(perp, 1.7), 1.42), up(benchAt, 0.8), up(C.clone().addScaledVector(bIn, -0.3), 1.5), up(benchAt, 0.6), 38);
    const kneelT = boxT + boxDur + 0.1;
    at(kneelT, () => { ajBusy = true; faceTo = yawOf(bIn.clone().negate()); if (A.kneel) player.cine(A.kneel, { fade: 0.6, speed: 1 }); d.cue("cloth", { gain: 0.6 }); });
    const boxCam0 = chestOut.clone().addScaledVector(bAx, 1.05).addScaledVector(bIn, 0.45);
    shot(kneelT + 0.3, 3.0, up(boxCam0, 1.0), up(chestOut, 0.3), up(boxCam0.clone().lerp(chestOut, 0.15), 0.95), up(chestOut, 0.3), 36);
    at(kneelT + 0.8, () => { boxSlide = { t0: kneelT + 0.8, dur: 1.2, from: 0, to: 1 }; d.cue("scrape", { gain: 0.8 }); });
    at(kneelT + 2.1, () => { lidOpen = { t0: kneelT + 2.1, dur: 1.4, from: 0, to: 1 }; d.cue("creak", { gain: 0.8 }); });
    at(kneelT + 2.7, () => d.cue("shimmer", { gain: 0.6 }));
    // close on the blade, flat in the box; the hand comes in
    const inBox = chestOut.clone().setY(floor + 0.3);
    shot(kneelT + 3.3, 4.6, up(chestOut.clone().addScaledVector(bAx, 0.55).addScaledVector(bIn, 0.25), 0.78), inBox, up(chestOut.clone().addScaledVector(bAx, 0.42).addScaledVector(bIn, 0.2), 0.7), inBox, 30);
    tc = kneelT + 3.0; line("film-blade", 0.1);
    const grabT = Math.max(tc, kneelT + 5.4);
    at(grabT, () => { vd.root.visible = false; vd.root.userData.taken = true; player.carry({ blade: true, sheath: false }); d.cue("ring", { gain: 0.9, fallback: () => d.cue("_ring") }); });
    at(grabT + 1.2, () => { lidOpen = { t0: grabT + 1.2, dur: 0.9, from: 1, to: 0 }; d.cue("thud", { gain: 0.8 }); });
    at(grabT + 2.2, () => { boxSlide = { t0: grabT + 2.2, dur: 1.3, from: 1, to: 0 }; d.cue("scrape", { gain: 0.6, rate: 1.1 }); });
    shot(grabT + 1.0, 4.2, up(C.clone().addScaledVector(bIn, -0.6).addScaledVector(bAx, 0.8), 1.45), up(kneelAt, 0.9), up(C.clone().addScaledVector(bIn, -0.5).addScaledVector(bAx, 0.7), 1.5), up(kneelAt, 1.2), 38);
    at(grabT + 3.0, () => { if (A.idle) player.cine(A.idle, { fade: 1.3 }); d.cue("cloth", { gain: 0.6 }); });
    at(grabT + 4.0, () => { player.carry({ blade: false, sheath: true }); d.cue("sheath", { gain: 0.8, fallback: () => d.cue("_click") }); });
    // 7 · Griot's change: she steps back, speaks; light swells round her; a flash; a bird of light on his shoulder.
    tc = grabT + 4.6;
    at(tc, () => { faceTo = yawOf(griot.root.position.clone().sub(kneelAt)); });
    const gNow = griotStand.clone().addScaledVector(toG, 0.4);
    const chCam = kneelAt.clone().lerp(gNow, 0.5).addScaledVector(new THREE.Vector3(-(gNow.z - kneelAt.z), 0, gNow.x - kneelAt.x).normalize(), 2.4);
    shot(tc, lineDur("film-eyes") + 5.6, up(chCam, 1.4), up(gNow, 1.2), up(chCam.clone().lerp(gNow, 0.15), 1.35), up(gNow, 1.3), 38);
    at(tc, () => gPlay("Idle_Talking_Loop", 0.4));
    line("film-eyes", 0.3);
    const chT = tc;
    at(chT, () => { change = { t0: chT }; d.cue("rise", { gain: 0.7 }); });
    at(chT + CH_GLOW, () => d.cue("flash", { gain: 0.8 }));
    at(chT + CH_GLOW + 0.3, () => d.cue("wings", { gain: 0.8 }));
    tc = chT + CH_GLOW + 2.0;
    shot(tc, 3.4, up(kneelAt.clone().addScaledVector(toG, 1.0).addScaledVector(sideG, 0.6), 1.6), up(kneelAt, 1.45), up(kneelAt.clone().addScaledVector(toG, 0.9).addScaledVector(sideG, 0.5), 1.6), up(kneelAt, 1.5), 32, ajShoulder);
    line("film-close", 0.6);
    // 8 · the white cut: to the curtain; he pulls it aside; white fills the screen.
    const curT = tc;
    const curDur = wd(kneelAt, curtainFront);
    walk(curT, () => player.root.position, curtainFront, curDur);
    const doorCam = curtainFront.clone().addScaledVector(r, 1.05).addScaledVector(f, -0.15);
    shot(curT, curDur + 0.3, up(doorCam, 1.55), up(C, 1.2), up(doorCam.clone().addScaledVector(f, -0.25), 1.55), up(C, 1.3), 44, ajHead);
    at(curT + curDur, () => { faceTo = yawOf(f); if (A.interact) player.cine(A.interact, { fade: 0.25, loop: false }); });
    shot(curT + curDur + 0.2, 3.0, up(curtainFront.clone().addScaledVector(f, -1.6).addScaledVector(r, 0.5), 1.45), up(home.door.pos, 1.3), up(curtainFront.clone().addScaledVector(f, -1.3).addScaledVector(r, 0.45), 1.45), up(home.door.pos, 1.3), 40);
    at(curT + curDur + 0.5, () => { pull = { t0: curT + curDur + 0.5, dur: 1.0 }; d.cue("curtain", { gain: 0.8 }); d.cue("wind", { gain: 0.7 }); });
    END = curT + curDur + 3.1;
    beats.sort((a, b) => a[0] - b[0]);
    shots.sort((a, b) => a.t - b.t);
  };

  // ---- the clock ----
  let clock = 0, T = 0, next = 0, holding = false, letterOpenedAt = 0, letterVoice = 0, playing = false, skipHold = 0, ended = false;
  const ease = (x: number) => x * x * (3 - 2 * x);
  const k01 = (t: number, t0: number, dur: number) => THREE.MathUtils.clamp((t - t0) / dur, 0, 1);

  // Scene state saved at start, put back at the end.
  const hidden: THREE.Object3D[] = [];
  const saved = { sun: 0, hemi: 0, env: 1, exp: 1, light: { i: 0, c: new THREE.Color(), d: 0, p: new THREE.Vector3() }, fov: 50 };
  const birdAt = new THREE.Vector3(), besideAt = new THREE.Vector3();
  /** Where the bird hovers: off his right shoulder, a little up and back, bobbing. */
  const beside = () => {
    const yaw = player.root.rotation.y, rgt = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)), fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    return besideAt.copy(ajShoulder()).addScaledVector(rgt, 0.42).addScaledVector(fwd, -0.12).add(new THREE.Vector3(0, 0.22 + Math.sin(clock * 2.4) * 0.03, 0));
  };

  const reset = () => {
    clock = 0; T = 0; next = 0; holding = false; ended = false; skipHold = 0; letterRead = false; skipClicked = false; letterVoice = 0;
    walkFrom = walkTo = null; faceTo = null; walkG = null; boxSlide = null; lidOpen = null; pull = null; change = null;
    gun.visible = true; vd.root.visible = false; vd.root.userData.taken = false; vd.setGlow(1.6);
    // Valin's dagger lies flat in its box (owner: "in a falling position, horizontally").
    vd.root.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    chest.position.copy(chestRest); hinge.rotation.x = 0; curU.uOpen.value = 0; dayU.uK.value = 0.3; curU.uDay.value = 0.25;
    player.root.position.copy(ajLie).setY(floor); player.root.rotation.y = yawOf(matAxis);
    player.carry({ pistol: false, sheath: false, blade: false });
    if (A.arise) { player.cine(A.arise, { fade: 0, loop: false, speed: 0 }); }
    griot.root.visible = true; griot.root.scale.setScalar(1);
    for (const m of gMats) { m.emissive.set("#ffb24a"); m.emissiveIntensity = 0; }
    shell.visible = false; sparks.visible = false; bird.visible = false; shellU.uK.value = 0; spU.uK.value = 0;
    paperIn = null; paper.visible = false; riseAt = 1e9; sitPhase = 0; sitClip = 0; standAt = 0; gStanding = false; ajBusy = false;
    crowF.root.visible = false; crowF.glow(0);
    letter.classList.remove("on"); letterClose.classList.remove("on"); white.style.transition = "none"; white.style.opacity = "0"; sub.style.opacity = "0";
    build();
  };

  const film = {
    get playing() { return playing; },
    /** The sound files the film uses (fetched at boot so the timeline can be built from their real lengths). */
    assets(): string[] {
      const vo = ["film-gasp", "film-alive", "film-where", "film-home", "film-howlong", "film-twenty", "film-valin", "film-broken", "film-me", "film-yes", "film-teach", "film-hands", "film-gear", "film-wait", "film-open", "film-letter", "film-blade", "film-eyes", "film-close"];
      const fx = ["room", "breath", "heartbeat", "gasp", "cloth", "step", "gun", "paper", "unfold", "scrape", "creak", "shimmer", "ring", "thud", "sheath", "rise", "flash", "wings", "curtain", "wind"];
      return [...vo.map((v) => `./assets/vo/${v}.m4a`), ...fx.map((x) => `./assets/sfx/film/${x}.m4a`)];
    },
    /** Start the film. Owner, 16 Dec: it plays every time; Skip (click, or hold Space) ends it. */
    start(_canSkip: boolean) {
      playing = true; reset();
      group.visible = true;
      // Inside the hut nothing outside is seen (the curtain is drawn): hide the world but the ground and the sky.
      hidden.length = 0;
      for (const c of world.scene.children) {
        if (c === group || c === player.root || c === world.terrain.group || (c as THREE.Light).isLight || c.type === "Mesh" && c.name === "sky" || !c.visible) continue;
        if (c.name === "sky" || c.userData.keepInFilm) continue;
        c.visible = false; hidden.push(c);
      }
      // A lamp-lit room, but readable (owner, 16 Dec: "the black is too much"): a soft fill from the sky through the
      // thatch and the door's cloth, lifted shadows; the oil lamp stays the warm key.
      saved.sun = world.sky.sun.intensity; saved.hemi = world.sky.hemi.intensity; saved.env = world.scene.environmentIntensity;
      saved.exp = world.post.final.uniforms.uExposure.value as number; saved.fov = camera.fov;
      saved.light = { i: d.light.intensity, c: d.light.color.clone(), d: d.light.distance, p: d.light.position.clone() };
      world.sky.sun.intensity = 0.12; world.sky.hemi.intensity = 0.34; world.scene.environmentIntensity = 0.3;
      d.light.color.set("#ff9a48"); d.light.distance = 9; d.light.position.copy(flameAt).setY(flameAt.y + 0.18);
      world.post.setGrade({ crush: 0.0, contrast: 1.04, saturation: 0.95, shadowTint: new THREE.Color(0.72, 0.8, 0.88), highlightTint: new THREE.Color(1.0, 0.84, 0.62), split: 0.06, vignette: 0.3, grain: 0.06, lift: 0.025 });
      world.post.setExposure(1.55);
      ui.classList.add("on");
      skipEl.style.display = "block";
      eyes(0, 14);
    },
    /** Step the film; "cut" once (the screen is white: put him outside and start play), then "done". */
    update(dt: number): "run" | "cut" | "done" {
      if (!playing) return "done";
      clock += dt;
      // Skip: click Skip, or hold Space.
      if (!ended) {
        skipHold = d.keys.skip() ? skipHold + dt : Math.max(0, skipHold - dt * 2);
        skipBar.style.width = `${Math.min(1, skipHold / 0.7) * 46}px`;
        if (skipHold > 0.7 || skipClicked) { T = END; next = beats.length; holding = false; letter.classList.remove("on"); white.style.transition = "none"; white.style.opacity = "1"; }
      }
      if (holding) {
        // Valin's voice reads it once the paper has opened; "Press E" shows when she has finished (or after a while
        // without a voice file); E or a click goes on.
        if (letterVoice === 0 && clock - letterOpenedAt > 1.2) { letterVoice = 1; say("film-letter"); }
        // Owner, 16 Dec: "Press E" shows from the start; it works once the paper has opened.
        letterClose.classList.add("on");
        if (clock - letterOpenedAt > 1.4 && (d.keys.read() || letterRead) || (navigator.webdriver && clock - letterOpenedAt > 3)) { holding = false; letter.classList.remove("on"); d.cue("paper", { gain: 0.6 }); }
      } else T += dt;
      while (next < beats.length && beats[next][0] <= T) beats[next++][1]();
      if (holding) T = LETTER_T + 0.02;
      // Sitting up: the Arise clip runs until his head is up at sitting height, then holds there until they stand.
      if (sitPhase === 1) {
        sitClip += dt;
        const hipY = (player.bones.mixamorigHips?.getWorldPosition(hipAt).y ?? floor) - floor;
        if ((ajHead().y - floor > 0.72 && hipY < 0.32) || hipY > 0.42 || T - riseAt > 3.2) { player.cineSpeed(0); sitPhase = 2; }
      } else if (sitPhase === 3 && A.arise && T - standAt > A.arise.duration - sitClip - 0.25) {
        sitPhase = 4; if (A.idle) player.cine(A.idle, { fade: 0.4 }); faceTo = yawOf(griotStand.clone().sub(ajLie));
      }

      // Ajire: walking moves him; a turn eases his facing.
      if (walkFrom && walkTo) {
        const k = k01(T, walkT0, walkDur);
        player.root.position.lerpVectors(walkFrom, walkTo, ease(k)).setY(floor);
        const dir = walkTo.clone().sub(walkFrom);
        if (dir.lengthSq() > 1e-4 && k < 1) faceTo = yawOf(dir);
        if (k >= 1) { walkFrom = walkTo = null; if (A.idle) player.cine(A.idle, { fade: 0.45 }); }
      }
      if (faceTo !== null) {
        const cur = player.root.rotation.y, dlt = Math.atan2(Math.sin(faceTo - cur), Math.cos(faceTo - cur));
        player.root.rotation.y = cur + dlt * Math.min(1, dt * 3.5);
        if (Math.abs(dlt) < 0.01) faceTo = null;
      }
      if (walkG) {
        const k = k01(T, walkG.t0, walkG.dur);
        const moving = walkG.from.distanceTo(walkG.to) > 0.3;
        if (moving && k < 1 && gAct?.getClip() !== gClips.get("Walk_Loop")) gPlay("Walk_Loop", 0.3);
        if (moving && k >= 1 && gAct?.getClip() === gClips.get("Walk_Loop")) gPlay("Idle_Loop", 0.3);
        griot.root.position.lerpVectors(walkG.from, walkG.to, ease(k));
        if (k < 1 && moving) griot.root.rotation.y = yawOf(walkG.to.clone().sub(walkG.from));
      }
      // She keeps her eyes on him whenever she is not walking.
      if (!walkG || k01(T, walkG.t0, walkG.dur) >= 1) {
        const want = yawOf(player.root.position.clone().sub(griot.root.position)), cur = griot.root.rotation.y;
        griot.root.rotation.y = cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, dt * 3);
      }
      player.cineUpdate(dt);
      griot.mixer.update(dt);
      // lying on the mat, not in it; he settles to the floor as he rises
      if (!walkFrom) player.root.position.y = floor + 0.05 * (1 - k01(T, riseAt + 0.5, 2.5));
      holdPaper();
      const ajWalk = !!walkFrom, gWalk = !!walkG && k01(T, walkG.t0, walkG.dur) < 1 && walkG.from.distanceTo(walkG.to) > 0.3;
      stepFoot("al", player.bones.mixamorigLeftFoot, ajWalk, 0.3); stepFoot("ar", player.bones.mixamorigRightFoot, ajWalk, 0.3);
      stepFoot("gl", griot.bones.foot_l ?? griot.bones.Foot_L, gWalk, 0.18); stepFoot("gr", griot.bones.foot_r ?? griot.bones.Foot_R, gWalk, 0.18);

      // The box, the lid, the blade's light.
      if (boxSlide) { const k = ease(k01(T, boxSlide.t0, boxSlide.dur)); chest.position.lerpVectors(chestRest, chestOut, THREE.MathUtils.lerp(boxSlide.from, boxSlide.to, k)); }
      if (lidOpen) hinge.rotation.x = -1.85 * THREE.MathUtils.lerp(lidOpen.from, lidOpen.to, ease(k01(T, lidOpen.t0, lidOpen.dur)));
      vd.root.visible = !vd.root.userData.taken && hinge.rotation.x < -0.25; // inside the closed box, unseen
      vd.setGlow(1.2 + 0.5 * Math.sin(clock * 2.2));

      // Griot's change: 0–2.6 s she glows and the shell swells, sparks spiral up; 2.6 s the flash (she is gone);
      // then the bird of light rises and arcs to his right shoulder (by 4.6 s) and stays there.
      let flashK = 0;
      if (change) {
        // 0–0.9 s she brightens and draws in; a short burst of light and sparks; the bird flies a small arc to hover
        // beside his right shoulder, a hand's width out, where the camera keeps it (owner: beside him, not in him).
        const c = T - change.t0, gp = griot.root.position;
        spU.uT.value = clock; spU.uPx.value = d.renderer.domElement.height;
        if (c < CH_GLOW) {
          const k = c / CH_GLOW;
          for (const m of gMats) m.emissiveIntensity = 4 * k * k;
          griot.root.scale.setScalar(1 - 0.25 * k * k);
          sparks.visible = true; sparks.position.copy(gp).setY(floor); spU.uK.value = k;
        } else {
          griot.root.visible = false; shell.visible = false;
          spU.uK.value = Math.max(0, 1 - k01(c, CH_GLOW, 0.8));
          if (spU.uK.value <= 0) sparks.visible = false;
          flashK = Math.max(0, 1 - k01(c, CH_GLOW, 0.35));
          bird.visible = true;
          const kb = ease(k01(c, CH_GLOW + 0.05, 1.0));
          const from = new THREE.Vector3(gp.x, floor + 1.1, gp.z);
          birdAt.lerpVectors(from, beside(), kb); birdAt.y += Math.sin(kb * Math.PI) * 0.35;
          bird.position.copy(birdAt);
          bird.scale.setScalar(0.2 + 0.03 * Math.sin(clock * 2.3));
        }
      } else if (bird.visible) bird.position.copy(beside());
      if (change && T - change.t0 > CH_GLOW + 1.05) bird.position.copy(beside());
      crowF.root.visible = bird.visible && crowF.ready;
      if (crowF.root.visible) {
        crowF.root.position.copy(bird.position); crowF.root.rotation.set(0.12, player.root.rotation.y, 0);
        crowF.update(dt, 4.6, 0.8);
        const gk = change ? Math.max(0, 1 - k01(T - change.t0, CH_GLOW, 1.8)) : 0;
        crowF.glow(gk); bird.scale.setScalar(0.12 + 0.3 * gk);
      }

      // The curtain, the day behind it, the white.
      curU.uT.value = clock;
      if (pull) {
        const k = k01(T, pull.t0, pull.dur);
        curU.uOpen.value = ease(k);
        dayU.uK.value = 0.3 + 9 * ease(k01(T, pull.t0 + 0.2, 1.4));
        curU.uDay.value = 0.25 + 2 * k;
        d.light.color.lerpColors(new THREE.Color("#ff9a48"), new THREE.Color("#fff3e0"), k);
        white.style.transition = "none";
        white.style.opacity = `${ease(k01(T, pull.t0 + 0.55, 1.5))}`;
      } else if (flashK > 0) { white.style.transition = "none"; white.style.opacity = `${(flashK * 0.45).toFixed(3)}`; }
      else if (change && white.style.opacity !== "0") white.style.opacity = "0";
      // The lamp breathes: a slow flicker, never a strobe; the change floods the room with gold.
      const fl = 0.9 + 0.06 * Math.sin(clock * 7.3) + 0.04 * Math.sin(clock * 12.1 + 1.3);
      const glow = change ? Math.max(0, Math.min(1, (T - change.t0) / CH_GLOW)) * (T - change.t0 < CH_GLOW ? 1 : flashK) : 0;
      d.light.intensity = (pull ? 7 + 30 * k01(T, pull.t0, 1.5) : 8) * fl + glow * 26;
      if (change && !pull) d.light.color.lerpColors(new THREE.Color("#ff9a48"), new THREE.Color("#ffd27a"), glow);
      flames.update(clock);

      // The eye: black; a slit; it closes; half open; a slow blink; open. The blur clears as he focuses (0–12 s).
      if (T < 12) {
        const o = T < 3.0 ? 0 : T < 4.0 ? 0.22 * ease(k01(T, 3.0, 1.0)) : T < 4.8 ? 0.22 * (1 - ease(k01(T, 4.0, 0.8))) : T < 6.6 ? 0.62 * ease(k01(T, 4.8, 1.8))
          : T < 7.1 ? 0.62 * (1 - 0.7 * ease(k01(T, 6.6, 0.5))) : 0.19 + 0.81 * ease(k01(T, 7.1, 3.0));
        eyes(o, 14 * (1 - ease(k01(T, 4.4, 7.0))));
      } else eyes(1, 0);

      // The camera: the shot whose window holds T, eased from its first frame to its last.
      let s = shots[0];
      for (const q of shots) if (T >= q.t) s = q;
      const k = ease(k01(T, s.t, s.d));
      camera.position.lerpVectors(s.p0, s.p1, k);
      // breathing hand-held drift
      camera.position.x += Math.sin(clock * 0.7) * 0.006; camera.position.y += Math.sin(clock * 0.9 + 1) * 0.005;
      camera.lookAt(s.look ? s.look() : new THREE.Vector3().lerpVectors(s.l0, s.l1, k));
      if (Math.abs(camera.fov - s.fov) > 0.01) { camera.fov = s.fov; camera.updateProjectionMatrix(); }

      // Subtitles fade on their own clock.
      if (subT > 0) { subT -= dt; if (subT <= 0) sub.style.opacity = "0"; }

      if (!ended && T >= END) { ended = true; return "cut"; }
      return ended ? "done" : "run";
    },
    /** Put the world back (after "cut"); the white fades off over play's first second. */
    end() {
      playing = false; group.visible = false;
      for (const c of hidden) c.visible = true;
      hidden.length = 0;
      world.sky.sun.intensity = saved.sun; world.sky.hemi.intensity = saved.hemi; world.scene.environmentIntensity = saved.env;
      world.post.setExposure(saved.exp);
      d.light.intensity = 0; d.light.color.copy(saved.light.c); d.light.distance = saved.light.d;
      camera.fov = saved.fov; camera.updateProjectionMatrix();
      world.shadows.invalidate();
      player.cine(null);
      player.carry({ pistol: true, sheath: true, blade: false });
      sub.style.opacity = "0"; letter.classList.remove("on"); skipEl.style.display = "none";
      eyes(1, 0);
      white.style.transition = "opacity 1.3s ease-out";
      requestAnimationFrame(() => { white.style.opacity = "0"; });
      setTimeout(() => { if (!playing) ui.classList.remove("on"); }, 1500);
    },
    /** Compile everything once at boot, into the post chain's target (the programs play uses). */
    prewarm() {
      group.visible = true; shell.visible = sparks.visible = bird.visible = crowF.root.visible = true;
      const rtWas = d.renderer.getRenderTarget();
      d.renderer.setRenderTarget(world.post.composer.readBuffer);
      d.renderer.compile(group, camera, world.scene);
      d.renderer.setRenderTarget(rtWas);
      group.visible = false; shell.visible = sparks.visible = bird.visible = crowF.root.visible = false;
    },
    /** Tests: run the film to time t without drawing (the letter closes by itself). */
    seek(t: number) { while (T < t && playing) { if (holding) { letterRead = true; letterClose.classList.add("on"); } film.update(1 / 30); } },
    get time() { return T; },
    get end_t() { return END; },
    get letter_t() { return LETTER_T; },
  };
  return film;
}
export type Film = NonNullable<Awaited<ReturnType<typeof createFilm>>>;
