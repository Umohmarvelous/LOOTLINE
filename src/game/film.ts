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
  const floor = H(C.x, C.z) + 0.01;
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
  const HINGE = new THREE.Vector3(0, 0.42, -0.257); // the lid's back edge in the box's own frame (the file's size)
  hinge.position.copy(HINGE);
  chest.add(hinge);
  if (props.chestlid) { props.chestlid.position.copy(HINGE).negate(); hinge.add(props.chestlid); }
  chest.scale.setScalar(0.85);
  // Valin's dagger inside, glyph-lit.
  const vd = createDagger("leaf");
  vd.root.position.set(0, 0.28, 0.02); vd.root.rotation.set(0, Math.PI / 2, Math.PI / 2);
  vd.root.scale.setScalar(1.1);
  chest.add(vd.root);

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
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 2.0).rotateX(-Math.PI / 2), matMat);
  mat.position.copy(matAt).setY(floor + 0.012); mat.rotation.y = matYaw; mat.receiveShadow = true;
  group.add(mat);
  const matAxis = new THREE.Vector3(Math.sin(matYaw), 0, Math.cos(matYaw)); // head end at +matAxis

  // The clay oil lamp: a small bowl with a flame beyond Griot as he first sees her (she is lit from behind); the point
  // light sits in the flame.
  const besideMat0 = new THREE.Vector3(C.x - matAt.x, 0, C.z - matAt.z).normalize();
  const head0 = matAt.clone().addScaledVector(matAxis, 0.78), kneel0 = matAt.clone().addScaledVector(matAxis, 0.42).addScaledVector(besideMat0, 0.62);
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

  // ---- Griot: the mannequin stand-in in her painted wrapper and head-tie, from the library's clips ----
  const [man, u1] = await Promise.all([loadGlb(d.renderer, "./assets/chars/mannequin.glb"), loadGlb(d.renderer, "./assets/anim/ual1.glb")]);
  const rtG = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
  const gClips = new Map<string, THREE.AnimationClip>();
  for (const n of ["Fixing_Kneeling", "Sitting_Talking_Loop", "Idle_Talking_Loop", "Interact", "Walk_Loop"]) { const c = rtG.clip(n); if (c) gClips.set(n, c); }
  const own = man.animations.find((c) => c.name === "Idle_A"); if (own) gClips.set("Idle_A", own);
  const griot = await createFigure(d.renderer, gClips, "griot");
  griot.root.visible = true;
  group.add(griot.root);
  let gAct: THREE.AnimationAction | null = null;
  const gPlay = (n: string, fade = 0.4, once = false) => {
    const c = gClips.get(n); if (!c) return;
    const a = griot.mixer.clipAction(c);
    a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.play();
    if (gAct && gAct !== a) { if (fade > 0) gAct.crossFadeTo(a, fade, false); else gAct.stop(); }
    gAct = a;
  };

  // ---- Ajire's clips: his own (Arise, Idle, Walking) and the library's hands (pick up, interact, kneel) ----
  const { rt } = await loadPlayerAssets(d.renderer);
  const A = {
    arise: player.ownClip("Arise"), idle: player.ownClip("Idle"), walk: player.ownClip("Walking"),
    pickup: rt.clip("PickUp_Table"), interact: rt.clip("Interact"), kneel: rt.clip("Fixing_Kneeling"),
  };

  // ---- the screen: eyelids, letterbox, subtitles, the letter, white, skip ----
  const ui = document.createElement("div");
  ui.id = "film";
  ui.innerHTML = `<style>
    #film{position:fixed;inset:0;z-index:40;pointer-events:none;font-family:Georgia,"Times New Roman",serif;display:none}
    #film.on{display:block}
    #film .lid{position:absolute;inset:0;background:#000}
    #film .bar{position:absolute;left:0;right:0;height:11.5vh;background:#000}
    #film .bar.t{top:0} #film .bar.b{bottom:0}
    #film .sub{position:absolute;left:0;right:0;bottom:2.4vh;text-align:center;color:#efe4cf;font-size:clamp(15px,1.55vw,21px);line-height:1.35;text-shadow:0 1px 3px #000;padding:0 14vw;opacity:0;transition:opacity .35s}
    #film .sub small{display:block;font:600 11px/1.6 ui-sans-serif,system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#d3a35a}
    #film .white{position:absolute;inset:0;background:#fffaf0;opacity:0}
    #film .skip{position:absolute;right:2.2vw;bottom:3.6vh;font:600 11px ui-sans-serif,system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#9b8f7c;opacity:0;transition:opacity .4s}
    #film .skip i{display:inline-block;height:2px;width:0;background:#d3a35a;vertical-align:middle;margin-left:8px}
    #film .letter{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.97);width:min(560px,80vw);padding:38px 44px 30px;
      background:radial-gradient(120% 90% at 50% 40%,#efe0bf 0%,#e2cca0 60%,#c9ad7c 100%);color:#3a2614;box-shadow:0 18px 60px #000c,inset 0 0 60px #8a5a2a55;
      border-radius:3px;opacity:0;transition:opacity .6s,transform .6s;pointer-events:auto}
    #film .letter.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
    #film .letter h3{margin:0 0 14px;font:600 12px ui-sans-serif,system-ui,sans-serif;letter-spacing:.26em;text-transform:uppercase;color:#7a4a1c}
    #film .letter p{margin:0;font-size:clamp(17px,1.6vw,21px);line-height:1.6;font-style:italic}
    #film .letter .sig{margin-top:16px;text-align:right;font-style:normal;font-size:15px;color:#6a3d16}
    #film .letter .close{margin-top:22px;font:600 11px ui-sans-serif,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#7a5a3a;text-align:center}
  </style>
  <div class="lid"></div><div class="bar t"></div><div class="bar b"></div><div class="sub"><small></small><span></span></div>
  <div class="letter"><h3>Valin's letter</h3><p>${LETTER}</p><div class="sig">Valin</div><div class="close">Press E or click when you have read it</div></div>
  <div class="white"></div><div class="skip">Hold Space to skip<i></i></div>`;
  document.body.appendChild(ui);
  const $ = (c: string) => ui.querySelector(c) as HTMLElement;
  const lid = $(".lid"), sub = $(".sub"), white = $(".white"), letter = $(".letter"), skipEl = $(".skip"), skipBar = $(".skip i");
  let letterRead = false;
  letter.addEventListener("click", () => { letterRead = true; });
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
  const say = (id: string) => {
    const l = lineOf(id); if (!l) return;
    subT = Math.max(3, 1.4 + l.text.length * 0.062);
    if (d.subtitles()) { sub.querySelector("small")!.textContent = l.who; sub.querySelector("span")!.textContent = l.text; sub.style.opacity = "1"; }
    d.radio(l.who === "Griot" ? subT * 0.9 : 0.25);
  };

  // ---- the shots: camera from → to (eased), with a lens; times in seconds of film time ----
  const eyeH = 0.2;
  const ajLie = matAt.clone(); // where his body lies (hips over the mat's middle)
  const head = matAt.clone().addScaledVector(matAxis, 0.78).setY(floor + eyeH);
  const besideMat = new THREE.Vector3(C.x - matAt.x, 0, C.z - matAt.z).normalize(); // from the mat toward the room
  const griotKneel = matAt.clone().addScaledVector(matAxis, 0.42).addScaledVector(besideMat, 0.62);
  const benchFront = benchAt.clone().addScaledVector(bIn, benchDepth / 2 + 0.42).addScaledVector(bAx, 0.4); // before the plate
  const kneelAt = chestOut.clone().addScaledVector(bIn, 0.62); // the box between him and the bench
  const headOf = new THREE.Vector3();
  const ajHead = () => { const b = player.bones.mixamorigHead; if (b) b.getWorldPosition(headOf); else headOf.copy(player.root.position).setY(floor + 1.6); return headOf; };
  const griotAside = W(-58, 0.66); // where Griot stands after the letter: by the wall, left of the door
  const doorStop = home.door.pos.clone().addScaledVector(f, -1.25).setY(floor);
  const curtainFront = home.door.pos.clone().addScaledVector(f, -0.62).setY(floor);
  type Shot = { t: number; d: number; p0: V3; l0: V3; p1: V3; l1: V3; fov: number; look?: () => V3 };
  const up = (p: V3, y: number) => p.clone().setY(floor + y);
  const shots: Shot[] = [];
  const shot = (t: number, dur: number, p0: V3, l0: V3, p1: V3, l1: V3, fov = 40, look?: () => V3) => shots.push({ t, d: dur, p0, l0, p1, l1, fov, look });
  const gHead = new THREE.Vector3();
  const griotHead = () => { const b = griot.bones.head ?? griot.bones.Head; if (b) b.getWorldPosition(gHead); else gHead.copy(griot.root.position).setY(floor + 1.0); return gHead; };

  // Beats: [film time, action]. The letter holds the clock until it is read.
  const beats: Array<[number, () => void]> = [];
  const at = (t: number, fn: () => void) => beats.push([t, fn]);
  let walkFrom: V3 | null = null, walkTo: V3 | null = null, walkT0 = 0, walkDur = 1, faceTo: number | null = null;
  const walk = (t: number, from: () => V3, to: V3, dur: number) => at(t, () => { walkFrom = from().clone(); walkTo = to.clone(); walkT0 = t; walkDur = dur; if (A.walk) player.cine(A.walk, { fade: 0.3, speed: 0.95 }); });
  const turn = (t: number, yaw: () => number) => at(t, () => { faceTo = yaw(); });

  // 1 · the eye (0–8 s): his eyes from the mat, up into Griot's face; the lamp behind her shoulder.
  shot(0, 8.2, head.clone().setY(floor + eyeH), up(griotKneel, 1.05), head.clone().setY(floor + eyeH + 0.03), up(griotKneel, 1.12), 30, griotHead);
  at(0.0, () => { griot.root.position.copy(griotKneel); griot.root.rotation.y = yawOf(head.clone().sub(griotKneel)); gPlay("Fixing_Kneeling", 0); });
  at(2.4, () => say("film-alive"));
  at(5.6, () => say("film-where"));
  // 2 · the hut (8.2–19 s): wide and low across the room: he rises, she stands and sits on her stool and tells him.
  const wideCam = W(30, 0.7, 0.55), wideLook = up(matAt, 0.5);
  shot(8.2, 6.0, wideCam, wideLook, W(24, 0.62, 0.6), up(matAt.clone().addScaledVector(besideMat, 0.3), 0.75), 38);
  at(8.6, () => say("film-home"));
  at(9.4, () => { if (A.arise) player.cine(A.arise, { fade: 0, loop: false, speed: 0.62 }); });
  at(12.6, () => { if (A.idle) player.cine(A.idle, { fade: 0.5 }); faceTo = yawOf(stoolAt.clone().sub(ajLie)); });
  // a two-shot from behind his shoulder onto Griot, now on her stool (she moves there on the cut)
  at(14.2, () => { griot.root.position.copy(stoolAt); griot.root.rotation.y = yawOf(ajLie.clone().sub(stoolAt)); gPlay("Sitting_Talking_Loop", 0); });
  const toG = stoolAt.clone().sub(ajLie).setY(0).normalize(), sideG = new THREE.Vector3(-toG.z, 0, toG.x);
  const ots = ajLie.clone().addScaledVector(toG, -0.85).addScaledVector(sideG, 0.38);
  shot(14.2, 5.0, up(ots, 1.62), up(stoolAt, 0.95), up(ots.clone().addScaledVector(toG, 0.15), 1.58), up(stoolAt, 0.95), 36);
  at(14.4, () => say("film-broken"));
  // 3 · the gun (19.2–25 s): he walks to the bench and takes it; close on the plate.
  walk(19.4, () => player.root.position, benchFront, 2.2);
  shot(19.2, 2.6, up(ajLie.clone().lerp(benchFront, -0.25), 1.6), up(benchFront, 0.9), up(ajLie.clone().lerp(benchFront, -0.15), 1.6), up(benchFront, 1.0), 40, ajHead);
  at(19.6, () => say("film-gun"));
  at(21.6, () => { faceTo = yawOf(benchAt.clone().sub(benchFront)); if (A.pickup) player.cine(A.pickup, { fade: 0.25, loop: false }); });
  const pickCam = benchAt.clone().addScaledVector(bIn, benchDepth / 2 + 0.55).addScaledVector(bAx, 1.75);
  shot(21.8, 2.8, up(pickCam, 1.25), up(plateAt.clone().addScaledVector(bIn, 0.25), 0.95), up(pickCam.clone().addScaledVector(bAx, -0.2), 1.2), up(plateAt.clone().addScaledVector(bIn, 0.25), 1.0), 32);
  at(22.25, () => { gun.visible = false; player.carry({ pistol: true }); });
  at(23.4, () => { if (A.idle) player.cine(A.idle, { fade: 0.4 }); });
  // 4 · to the door (24.6–29 s): behind him; light leaks round the curtain. Griot: "Wait."
  walk(24.6, () => player.root.position, doorStop, 2.6);
  const dDir = doorStop.clone().sub(benchFront).setY(0).normalize(), dSide = new THREE.Vector3(-dDir.z, 0, dDir.x);
  const awayG = dSide.dot(stoolAt.clone().sub(benchFront)) > 0 ? -1 : 1;
  shot(24.6, 4.6, up(benchFront.clone().addScaledVector(dDir, -1.2).addScaledVector(dSide, 0.5 * awayG), 1.7), up(doorStop, 1.2), up(doorStop.clone().addScaledVector(dDir, -2.0).addScaledVector(dSide, 0.55 * awayG), 1.65), up(home.door.pos, 1.3), 42, ajHead);
  at(25.6, () => { walkG = { from: griot.root.position.clone(), to: stoolAt.clone().addScaledVector(besideMat, 0.45), t0: 25.6, dur: 1.0 }; });
  at(27.0, () => say("film-wait"));
  turn(27.6, () => yawOf(griot.root.position.clone().sub(doorStop)));
  // 5 · the letter (29 s): two-shot across them; she hands it over; the letter opens and holds the film.
  const mid = doorStop.clone().lerp(stoolAt, 0.5);
  const side2 = new THREE.Vector3().subVectors(stoolAt, doorStop).normalize();
  const perp = new THREE.Vector3(-side2.z, 0, side2.x);
  shot(29.0, 4.0, up(mid.clone().addScaledVector(perp, 2.0), 1.45), up(mid, 1.2), up(mid.clone().addScaledVector(perp, 1.75), 1.42), up(mid, 1.25), 34);
  at(29.0, () => { const g = griot.root.position; const to = doorStop.clone().addScaledVector(side2, 0.85); walkG = { from: g.clone(), to, t0: 29.0, dur: 1.4 }; });
  at(30.6, () => { gPlay("Interact", 0.3, true); if (A.interact) player.cine(A.interact, { fade: 0.3, loop: false }); });
  const LETTER_T = 31.8;
  at(LETTER_T, () => { letter.classList.add("on"); holding = true; letterOpenedAt = clock; });
  at(LETTER_T + 0.01, () => { if (A.idle) player.cine(A.idle, { fade: 0.5 }); gPlay("Idle_Talking_Loop", 0.5); });
  // 6 · the box (32–41 s): back to the bench; he kneels; the box slides out; the lid opens on the glowing blade.
  at(32.0, () => { walkG = { from: griot.root.position.clone(), to: griotAside.clone(), t0: 32.0, dur: 2.2 }; });
  walk(32.2, () => player.root.position, kneelAt, 2.4);
  shot(32.0, 2.8, up(mid.clone().addScaledVector(perp, 1.75), 1.42), up(benchAt, 0.8), up(C.clone().addScaledVector(bIn, -0.3), 1.5), up(benchAt, 0.6), 38);
  at(34.7, () => { faceTo = yawOf(bIn.clone().negate()); if (A.kneel) player.cine(A.kneel, { fade: 0.4 }); });
  const boxCam0 = chestOut.clone().addScaledVector(bAx, 1.05).addScaledVector(bIn, 0.45);
  shot(34.8, 6.4, up(boxCam0, 1.0), up(chestOut, 0.3), up(boxCam0.clone().lerp(chestOut, 0.2), 0.92), up(chestOut, 0.28), 36);
  void along;
  at(35.2, () => { boxSlide = { t0: 35.2, dur: 1.1 }; });
  at(36.6, () => { lidOpen = { t0: 36.6, dur: 1.2, from: 0, to: 1 }; });
  at(37.4, () => say("film-blade"));
  at(39.2, () => { vd.root.visible = false; player.carry({ blade: true, sheath: false }); });
  at(40.2, () => { lidOpen = { t0: 40.2, dur: 0.8, from: 1, to: 0 }; });
  at(40.6, () => { if (A.idle) player.cine(A.idle, { fade: 0.5 }); });
  at(41.2, () => { player.carry({ blade: false, sheath: true }); });
  // 7 · the white cut (41.4–47 s): to the curtain; "Go."; he pulls it aside; white fills the screen.
  walk(41.6, () => player.root.position, curtainFront, 3.0);
  const doorCam = curtainFront.clone().addScaledVector(r, 1.05).addScaledVector(f, -0.15);
  shot(41.4, 3.6, up(doorCam, 1.55), up(C, 1.2), up(doorCam.clone().addScaledVector(f, -0.25), 1.55), up(C, 1.3), 44, ajHead);
  at(41.8, () => say("film-go"));
  at(44.6, () => { faceTo = yawOf(f); if (A.interact) player.cine(A.interact, { fade: 0.25, loop: false }); });
  shot(45.0, 2.5, up(curtainFront.clone().addScaledVector(f, -1.6).addScaledVector(r, 0.5), 1.45), up(home.door.pos, 1.3), up(curtainFront.clone().addScaledVector(f, -1.3).addScaledVector(r, 0.45), 1.45), up(home.door.pos, 1.3), 40);
  at(45.3, () => { pull = { t0: 45.3, dur: 1.0 }; });
  const END = 47.4;

  // ---- the clock ----
  let clock = 0, T = 0, next = 0, holding = false, letterOpenedAt = 0, playing = false, skippable = false, skipHold = 0, ended = false;
  let walkG: { from: V3; to: V3; t0: number; dur: number } | null = null;
  let boxSlide: { t0: number; dur: number } | null = null;
  let lidOpen: { t0: number; dur: number; from: number; to: number } | null = null;
  let pull: { t0: number; dur: number } | null = null;
  const ease = (x: number) => x * x * (3 - 2 * x);
  const k01 = (t: number, t0: number, dur: number) => THREE.MathUtils.clamp((t - t0) / dur, 0, 1);

  // Scene state saved at start, put back at the end.
  const hidden: THREE.Object3D[] = [];
  const saved = { sun: 0, hemi: 0, env: 1, exp: 1, light: { i: 0, c: new THREE.Color(), d: 0, p: new THREE.Vector3() }, fov: 50 };

  const reset = () => {
    clock = 0; T = 0; next = 0; holding = false; ended = false; skipHold = 0; letterRead = false;
    walkFrom = walkTo = null; faceTo = null; walkG = null; boxSlide = null; lidOpen = null; pull = null;
    gun.visible = true; vd.root.visible = true; vd.setGlow(1.6);
    chest.position.copy(chestRest); hinge.rotation.x = 0; curU.uOpen.value = 0; dayU.uK.value = 0.3; curU.uDay.value = 0.25;
    player.root.position.copy(ajLie).setY(floor); player.root.rotation.y = yawOf(matAxis.clone().negate());
    player.carry({ pistol: false, sheath: false, blade: false });
    if (A.arise) { player.cine(A.arise, { fade: 0, loop: false, speed: 0 }); }
    letter.classList.remove("on"); white.style.transition = "none"; white.style.opacity = "0"; sub.style.opacity = "0";
    beats.sort((a, b) => a[0] - b[0]);
  };

  const film = {
    get playing() { return playing; },
    /** Start the film (skippable after the first view). */
    start(canSkip: boolean) {
      playing = true; skippable = canSkip; reset();
      group.visible = true;
      // Inside the hut nothing outside is seen (the curtain is drawn): hide the world but the ground and the sky.
      hidden.length = 0;
      for (const c of world.scene.children) {
        if (c === group || c === player.root || c === world.terrain.group || (c as THREE.Light).isLight || c.type === "Mesh" && c.name === "sky" || !c.visible) continue;
        if (c.name === "sky" || c.userData.keepInFilm) continue;
        c.visible = false; hidden.push(c);
      }
      // A lamp-lit room: the sun and sky light down to a breath, the oil lamp the key.
      saved.sun = world.sky.sun.intensity; saved.hemi = world.sky.hemi.intensity; saved.env = world.scene.environmentIntensity;
      saved.exp = world.post.final.uniforms.uExposure.value as number; saved.fov = camera.fov;
      saved.light = { i: d.light.intensity, c: d.light.color.clone(), d: d.light.distance, p: d.light.position.clone() };
      world.sky.sun.intensity = 0.04; world.sky.hemi.intensity = 0.05; world.scene.environmentIntensity = 0.05;
      d.light.color.set("#ff9a48"); d.light.distance = 7.5; d.light.position.copy(flameAt).setY(flameAt.y + 0.18);
      world.post.setGrade({ crush: 0.06, contrast: 1.16, saturation: 0.9, shadowTint: new THREE.Color(0.6, 0.72, 0.82), highlightTint: new THREE.Color(1.0, 0.8, 0.56), split: 0.08, vignette: 0.55, grain: 0.07 });
      world.post.setExposure(1.25);
      ui.classList.add("on");
      skipEl.style.opacity = canSkip ? "1" : "0";
      eyes(0, 14);
    },
    /** Step the film; "cut" once (the screen is white: put him outside and start play), then "done". */
    update(dt: number): "run" | "cut" | "done" {
      if (!playing) return "done";
      clock += dt;
      // Skip: hold Space (after the first view).
      if (skippable && !ended) {
        skipHold = d.keys.skip() ? skipHold + dt : Math.max(0, skipHold - dt * 2);
        skipBar.style.width = `${Math.min(1, skipHold / 0.7) * 46}px`;
        if (skipHold > 0.7) { T = END; next = beats.length; white.style.transition = "none"; white.style.opacity = "1"; }
      }
      if (holding) {
        if (d.keys.read() || letterRead || (navigator.webdriver && clock - letterOpenedAt > 3)) { holding = false; letter.classList.remove("on"); }
      } else T += dt;
      while (next < beats.length && beats[next][0] <= T) beats[next++][1]();
      if (holding) T = LETTER_T + 0.02;

      // Ajire: walking moves him; a turn eases his facing.
      if (walkFrom && walkTo) {
        const k = k01(T, walkT0, walkDur);
        player.root.position.lerpVectors(walkFrom, walkTo, ease(k)).setY(floor);
        const dir = walkTo.clone().sub(walkFrom);
        if (dir.lengthSq() > 1e-4 && k < 1) faceTo = yawOf(dir);
        if (k >= 1) { walkFrom = walkTo = null; if (A.idle) player.cine(A.idle, { fade: 0.35 }); }
      }
      if (faceTo !== null) {
        const cur = player.root.rotation.y, dlt = Math.atan2(Math.sin(faceTo - cur), Math.cos(faceTo - cur));
        player.root.rotation.y = cur + dlt * Math.min(1, dt * 5);
        if (Math.abs(dlt) < 0.01) faceTo = null;
      }
      if (walkG) {
        const k = k01(T, walkG.t0, walkG.dur);
        // Griot walks while she moves, then stands and talks.
        if (k < 1 && gAct?.getClip().name !== gClips.get("Walk_Loop")?.name) gPlay("Walk_Loop", 0.25);
        if (k >= 1 && gAct?.getClip() === gClips.get("Walk_Loop")) gPlay("Idle_Talking_Loop", 0.35);
        griot.root.position.lerpVectors(walkG.from, walkG.to, ease(k));
        if (k < 1) griot.root.rotation.y = yawOf(walkG.to.clone().sub(walkG.from));
        else griot.root.rotation.y = yawOf(player.root.position.clone().sub(griot.root.position));
      }
      player.cineUpdate(dt);
      griot.mixer.update(dt);

      // The box, the lid, the blade's light.
      if (boxSlide) chest.position.lerpVectors(chestRest, chestOut, ease(k01(T, boxSlide.t0, boxSlide.dur)));
      if (lidOpen) hinge.rotation.x = -1.85 * THREE.MathUtils.lerp(lidOpen.from, lidOpen.to, ease(k01(T, lidOpen.t0, lidOpen.dur)));
      vd.setGlow(1.2 + 0.5 * Math.sin(clock * 2.2));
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
      }
      // The lamp breathes: a slow flicker, never a strobe.
      const fl = 0.9 + 0.06 * Math.sin(clock * 7.3) + 0.04 * Math.sin(clock * 12.1 + 1.3);
      d.light.intensity = (pull ? 7 + 30 * k01(T, pull.t0, 1.5) : 7) * fl;
      flames.update(clock);

      // The eye: a slit, closing, half open, a blink, open; the blur clears as he focuses.
      if (T < 8.2) {
        const o = T < 1.4 ? 0 : T < 2.0 ? 0.25 * ease(k01(T, 1.4, 0.6)) : T < 2.6 ? 0.25 * (1 - ease(k01(T, 2.0, 0.6))) : T < 3.6 ? 0.6 * ease(k01(T, 2.6, 1.0))
          : T < 3.9 ? 0.6 * (1 - ease(k01(T, 3.6, 0.3))) : ease(k01(T, 3.9, 1.6));
        eyes(o, 14 * (1 - ease(k01(T, 2.4, 4.8))));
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
      sub.style.opacity = "0"; letter.classList.remove("on"); skipEl.style.opacity = "0";
      eyes(1, 0);
      white.style.transition = "opacity 1.3s ease-out";
      requestAnimationFrame(() => { white.style.opacity = "0"; });
      setTimeout(() => { if (!playing) ui.classList.remove("on"); }, 1500);
    },
    /** Compile everything once at boot (the film's programs are new: the double-sided hut, the cloth cards). */
    prewarm() {
      group.visible = true;
      d.renderer.compile(group, camera, world.scene);
      group.visible = false;
    },
    /** Tests: run the film to time t without drawing (the letter closes by itself). */
    seek(t: number) { while (T < t && playing) { if (holding) letterRead = true; film.update(1 / 30); } },
    get time() { return T; },
  };
  return film;
}
export type Film = NonNullable<Awaited<ReturnType<typeof createFilm>>>;
