// Phase 0 design renders (BRIEF §13): every feature shown in the game's own world and light before it is built.
// URL: ?dev=design&board=<name>  (capture: window.__cap.frame(t, opts) with per-board options; work/design_shots.mjs)
// Boards: line, dagger, ajire, guards, eleni, blood, lens, hud, topdown, film, families, day, modes.
import * as THREE from "three";
import { createRenderer, gltfLoader } from "../render/renderer";
import { createWorld, type World } from "../world/world";
import { DAWN, LOOKS, STYLIZED, lerpLook, sunDirection } from "../world/sky";
import layout from "../world/layout.json";
import { exposeCapture } from "./capture";
import { createLine, createScar, drape, shiftedPath, smoothPath, type Line } from "../fx/line";
import { createFigure, createWarrior, loadClips, obelisk, type Figure, type GuardKind } from "../fx/figures";
import { createDagger, type DaggerKind } from "../fx/dagger";
import { createHealthOverlay } from "../fx/health";
import { createLens } from "../game/lens";
import { createHud, type SkinId } from "../game/hud";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

type Opts = Record<string, unknown>;
interface Board { frame(t: number, o: Opts): void }
interface Ctx { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; world: World; H: (x: number, z: number) => number; clips: Map<string, THREE.AnimationClip> }

// ---- shared staging --------------------------------------------------------------------------------------------
const A0 = layout.buildings.find((b) => b.id === "A0")!;
const TO_TREE = new THREE.Vector2(-A0.pos[0], -A0.pos[1]).normalize();
const SPAWN = new THREE.Vector2(A0.pos[0], A0.pos[1]).addScaledVector(TO_TREE, 6.6);
const SIDE = new THREE.Vector2(-TO_TREE.y, TO_TREE.x); // to Ajire's left when facing the Acacia
const yawTo = (dx: number, dz: number) => Math.atan2(dx, dz); // three.js yaw for an object facing +Z
const FACE_TREE = yawTo(TO_TREE.x, TO_TREE.y);

function setCam(c: Ctx, p: [number, number, number], at: [number, number, number], fov = 50) {
  c.camera.position.set(p[0], c.H(p[0], p[2]) + p[1], p[2]);
  c.camera.lookAt(at[0], c.H(at[0], at[2]) + at[1], at[2]);
  c.camera.fov = fov;
  c.camera.updateProjectionMatrix();
}
function put(c: Ctx, o: THREE.Object3D, x: number, z: number, yaw = 0, lift = 0) { o.position.set(x, c.H(x, z) + lift, z); o.rotation.y = yaw; c.world.scene.add(o); return o; }
/** Point along the spawn → Acacia line, `along` m toward the tree and `side` m to the left. */
const at = (along: number, side = 0): [number, number] => [SPAWN.x + TO_TREE.x * along + SIDE.x * side, SPAWN.y + TO_TREE.y * along + SIDE.y * side];

let blobTex: THREE.CanvasTexture | null = null;
function blob(c: Ctx, x: number, z: number, r = 0.5, k = 0.55) {
  if (!blobTex) {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.55, "rgba(0,0,0,.6)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0, alphaMap: blobTex, transparent: true, opacity: k, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 4;
  return put(c, m, x, z, 0, 0.03);
}

/** Ajire: option A, the African Warrior, in his idle pose (clip time t). */
async function ajireA(c: Ctx, x: number, z: number, yaw: number, clip = "Idle", t = 0.6) {
  const w = await createWarrior(c.renderer);
  const a = w.mixer.clipAction(w.clips.find((k) => k.name === clip) ?? w.clips[0]);
  a.play();
  w.mixer.setTime(t);
  put(c, w.root, x, z, yaw);
  blob(c, x, z, 0.45);
  return w;
}

let haloT: THREE.CanvasTexture | null = null;
function haloTex() {
  if (haloT) return haloT;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (haloT = new THREE.CanvasTexture(cv));
}

async function figure(c: Ctx, kind: GuardKind | "ajire-mannequin", x: number, z: number, yaw: number, clip: string, t: number, eleni = false, ek?: Parameters<typeof createFigure>[4]): Promise<Figure> {
  const f = await createFigure(c.renderer, c.clips, kind, eleni, ek);
  f.pose(clip, t);
  put(c, f.root, x, z, yaw);
  blob(c, x, z, ek === "nestling" ? 0.25 : 0.5);
  return f;
}

/** The Line's first stretch: from Ajire's hut door toward the Acacia along the street (true path, gently curved). */
function firstStretch(len = 46): Array<[number, number]> {
  const ctrl: Array<[number, number]> = [];
  for (let i = 0; i <= 6; i++) { const s = -3 + (len / 6) * i; ctrl.push(at(s, Math.sin(i * 1.3) * 0.9 - 0.6)); }
  return smoothPath(ctrl, 0.3);
}

/** Rendering with the world, plus extra post passes a board adds. */
function render(c: Ctx, t: number) { c.world.update(t); c.renderer.info.reset(); c.world.render(t); }

function label(html: string, css: string) {
  const d = document.createElement("div");
  d.style.cssText = `position:fixed;color:#f3e9d8;font:600 15px/1.3 "Avenir Next",system-ui,sans-serif;text-shadow:0 1px 4px #000,0 0 12px #000a;pointer-events:none;${css}`;
  d.innerHTML = html;
  document.body.appendChild(d);
  return d;
}

// ---- boards ----------------------------------------------------------------------------------------------------

/** The Line and its states, at the spawn. Every event happens about 11 m along the rope. */
async function boardLine(c: Ctx): Promise<Board> {
  const path = firstStretch();
  const scar = createScar(path, c.H, 0.8);
  c.world.scene.add(scar.mesh);
  const rope = createLine(drape(path, c.H, 0.25, 0));
  c.world.scene.add(rope.mesh);
  const EV = 11; // metres along the rope
  const evP = rope.curve.getPointAt(EV / rope.length);
  // The shifted Line (state "shifted"): pushed off the scar with slack coils, dim and flickering.
  const sp = shiftedPath(path, 7, 2.4, 4);
  const shifted = createLine(sp.map(([x, z, l]) => new THREE.Vector3(x, c.H(x, z) + l, z)));
  shifted.setHealth((s) => 0.5 + 0.25 * Math.sin(s * 0.7));
  c.world.scene.add(shifted.mesh);
  // A cut (state "dead"): two charred ends with a gap at EV.
  const cutAt = Math.round(EV / 0.3);
  const cutA = createLine(drape(path.slice(0, cutAt - 2), c.H)), cutB = createLine(drape(path.slice(cutAt + 2), c.H));
  cutA.setHealth((s) => (s > cutA.length - 3 ? 0 : 1));
  cutB.setHealth((s) => (s < 3 ? 0 : 1));
  c.world.scene.add(cutA.mesh, cutB.mesh);
  const aj = await ajireA(c, ...at(3, 1.7), FACE_TREE - 0.25);
  // A Hunter crossing the rope (state "burn"): the Line burns it.
  const hunter = await figure(c, "askari", evP.x, evP.z, FACE_TREE + Math.PI / 2, "Zombie_Walk_Fwd_Loop", 0.3, true, "hunter");
  // Valin's dagger touching the rope, its tip on the relight front (state "relight").
  const dagger = createDagger("leaf");
  dagger.root.scale.setScalar(1.25);
  const dir = new THREE.Vector3(-SIDE.x * 0.55, -0.8, -SIDE.y * 0.55).normalize();
  dagger.root.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  dagger.root.position.copy(evP).addScaledVector(dir, -0.3 * 1.25).add(new THREE.Vector3(0, 0.05, 0));
  c.world.scene.add(dagger.root);

  const show = (m: THREE.Object3D, v: boolean) => (m.visible = v);
  return {
    frame(t, o) {
      const st = (o.state as string) ?? "healthy";
      show(shifted.mesh, st === "shifted");
      show(rope.mesh, st !== "shifted" && st !== "dead");
      show(cutA.mesh, st === "dead"); show(cutB.mesh, st === "dead");
      show(hunter.root, st === "burn");
      show(dagger.root, st === "relight");
      show(aj.root, st !== "relight");
      // The scar shows only where the Line is off its path (it lies under a healthy rope).
      scar.uniforms.uGain.value = st === "shifted" ? 1.1 : st === "dead" ? 0.9 : 0;
      rope.burn(null); rope.relight(-1);
      if (st === "healthy") rope.setHealth(() => 1);
      if (st === "damaged") rope.setHealth((s) => (s > EV - 3.5 && s < EV + 3.5 ? 0.6 : 1));
      if (st === "burn") { rope.setHealth(() => 1); rope.burn(evP.clone().add(new THREE.Vector3(0, 0.1, 0)), 1.6, 0.8); }
      if (st === "relight") { rope.setHealth((s) => (s < EV ? 1 : 0)); rope.relight(EV); }
      for (const l of [rope, shifted, cutA, cutB] as Line[]) l.update(t);
      scar.update(t);
      if (st === "relight") {
        const p = evP.clone().addScaledVector(new THREE.Vector3(SIDE.x, 0, SIDE.y), -1.7).addScaledVector(new THREE.Vector3(TO_TREE.x, 0, TO_TREE.y), -0.3);
        c.camera.position.set(p.x, c.H(p.x, p.z) + 0.8, p.z);
        c.camera.lookAt(evP.x + TO_TREE.x * 0.1, evP.y + 0.05, evP.z + TO_TREE.y * 0.1);
        c.camera.fov = 46; c.camera.updateProjectionMatrix();
      } else if (st === "shifted") { const [x, z] = at(-2, -4), [tx, tz] = at(13, 0); setCam(c, [x, 3.2, z], [tx, 0, tz], 55); }
      else { const [x, z] = at(4, -5.2), [tx, tz] = at(9.5, 0); setCam(c, [x, 2.0, z], [tx, 0.3, tz], 52); }
      render(c, t);
    },
  };
}

/** Valin's dagger: three options on a woven mat in lamp light (in the hut set). */
async function boardDagger(c: Ctx): Promise<Board> {
  const set = await hutSet(c);
  const kinds: DaggerKind[] = ["leaf", "curve", "cross"];
  kinds.forEach((k, i) => {
    const d = createDagger(k);
    d.root.position.set(set.origin.x - 0.25 + i * 0.25, set.origin.y + 0.05, set.origin.z + 0.9);
    d.root.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + 0.06 * (i - 1));
    c.world.scene.add(d.root);
    label(`<b>${"ABC"[i]}. ${["Leaf blade", "Curved blade", "Cross-hilt"][i]}</b>`, `left:${22 + i * 26}%;bottom:7%`);
  });
  return {
    frame(t) {
      setCam(c, [0, 0, 0], [0, 0, 0]);
      c.camera.position.set(set.origin.x, set.origin.y + 0.62, set.origin.z + 1.32);
      c.camera.lookAt(set.origin.x, set.origin.y + 0.02, set.origin.z + 0.9);
      c.camera.fov = 42; c.camera.updateProjectionMatrix();
      set.update(t);
      render(c, t);
    },
  };
}

/** Ajire: option A (African Warrior) beside option B (the painted mannequin, same rig as the guards). */
async function boardAjire(c: Ctx): Promise<Board> {
  const [ax, az] = at(3, 1.0), [bx, bz] = at(3, -1.0);
  await ajireA(c, ax, az, FACE_TREE - 0.3);
  const b = await figure(c, "ajire-mannequin", bx, bz, FACE_TREE + 0.3, "Idle_A", 0.5);
  const d = createDagger("leaf");
  d.root.scale.setScalar(1.6);
  b.bones["hand_r"].add(d.root);
  label("<b>A. African Warrior</b><br><small>its own rig: 6 moves now, the rest moved over in Phase 1</small>", "left:14%;bottom:8%;max-width:30%");
  label("<b>B. The mannequin, painted as Ajire</b><br><small>same rig as the guards: every move works at once</small>", "right:12%;bottom:8%;max-width:30%;text-align:right");
  return {
    frame(t) {
      const [cx, cz] = at(8.6, 0), [tx, tz] = at(3, 0);
      setCam(c, [cx, 1.3, cz], [tx, 1.0, tz], 38);
      render(c, t);
    },
  };
}

const GUARDS: Array<[GuardKind, string, string, string, number]> = [
  ["askari", "Askari", "pawn · 1 Thread · up to 3", "2 / 4 / 2 / 3", 0],
  ["nyati", "Nyati", "knight · 3 Thread · 1", "4 / 3 / 3 / 4", 0],
  ["mganga", "Mganga", "bishop · 5 Thread · 1", "2 / 2 / 2 / 5", 0],
  ["ngome", "Ngome", "rook · 4 Thread · 1", "5 / 2 / 5 / 3", 0],
  ["nyota", "Nyota", "queen · 8 Thread · once a run", "5 / 4 / 5 / 5", 0],
];
const POSES: Record<GuardKind, [string, number]> = {
  askari: ["Idle_Shield_Loop", 0.4], nyati: ["Sword_Block", 0.3], mganga: ["Idle_A", 0.6], ngome: ["Idle_Shield_Loop", 1.1], nyota: ["Idle_FoldArms_Loop", 0.8],
};

/** The five guards in a row by the Acacia, with their cards. */
async function boardGuards(c: Ctx, eleni = false): Promise<Board> {
  // The row faces the sun (the camera stands on the sun side), so the figures are lit from the front.
  const sd = new THREE.Vector2(Math.sin(THREE.MathUtils.degToRad(LOOKS[0].azimuth)), -Math.cos(THREE.MathUtils.degToRad(LOOKS[0].azimuth))).normalize();
  const fwd = sd.clone(), row = new THREE.Vector2(fwd.y, -fwd.x);
  const base = new THREE.Vector2(-22, -22); // north-west of the Acacia: open ground in sun, the tree behind
  const figs: Figure[] = [];
  const EL: Array<[GuardKind, string, string, string, string]> = [
    ["askari", "hunter", "Hunter", "chases Ajire", "Zombie_Walk_Fwd_Loop"],
    ["nyati", "severer", "Severer", "runs to cut the Line", "Sword_Regular_A"],
    ["mganga", "whisperer", "Whisperer", "hides 15–20 m off; violet orb", "Spell_Simple_Enter"],
    ["nyota", "thief", "Soul Thief", "steals a soul-piece, runs to an obelisk", "Walk_Carry_Loop"],
    ["askari", "nestling", "Nestling", "small; wakes under a knotted house", "Zombie_Scratch"],
  ];
  for (let i = 0; i < 5; i++) {
    const p = base.clone().addScaledVector(row, (i - 2) * 2.1);
    const yaw = yawTo(fwd.x, fwd.y) + (i - 2) * -0.12;
    if (!eleni) {
      const [k] = GUARDS[i];
      figs.push(await figure(c, k, p.x, p.y, yaw, POSES[k][0], POSES[k][1]));
    } else {
      const [k, ek, , , clip] = EL[i];
      figs.push(await figure(c, k, p.x, p.y, yaw, clip, 0.35, true, ek as never));
    }
  }
  if (eleni) { const ob = obelisk(); const p = base.clone().addScaledVector(fwd, -9).addScaledVector(row, 3.5); put(c, ob, p.x, p.y, 0.4); }
  const lab = (i: number) => (eleni
    ? `<b style="font-size:17px">${EL[i][2]}</b><br><small>${EL[i][3]}</small>`
    : `<b style="font-size:17px">${GUARDS[i][1]}</b><br><small>${GUARDS[i][2]}</small><br><small style="opacity:.8">Str / Stl / End / Vig ${GUARDS[i][3]}</small>`);
  for (let i = 0; i < 5; i++) label(lab(i), `left:${4 + i * 19.2}%;bottom:5%;width:17%;text-align:center`);
  return {
    frame(t) {
      const cpos = base.clone().addScaledVector(fwd, 7.4);
      setCam(c, [cpos.x, 1.35, cpos.y], [base.x, 1.0, base.y], 50);
      for (const f of figs) f.update(0, t);
      render(c, t);
    },
  };
}

/** Third-person view at the spawn, used by the blood, lens and HUD boards. */
async function gameplayView(c: Ctx) {
  const path = firstStretch();
  const rope = createLine(drape(path, c.H, 0.25, 0));
  rope.setHealth((s) => (s > 14 && s < 19 ? 0.55 : 1));
  c.world.scene.add(rope.mesh);
  const [ax, az] = at(0.5, 1.6);
  const aj = await ajireA(c, ax, az, FACE_TREE - 0.15);
  // The rifle, held at the hip pointing down the street (placed in the world for these stills).
  const rifle = (await gltfLoader(c.renderer).loadAsync("./assets/gear/rifle.glb")).scene;
  const rb = new THREE.Box3().setFromObject(rifle), rs = rb.getSize(new THREE.Vector3());
  rifle.scale.multiplyScalar(0.95 / Math.max(rs.x, rs.y, rs.z));
  const rbox = new THREE.Box3().setFromObject(rifle);
  rifle.position.sub(rbox.getCenter(new THREE.Vector3()));
  const rg = new THREE.Group(); rg.add(rifle);
  // Its long axis is z in the file: point it along Ajire's facing.
  rg.position.set(ax + TO_TREE.x * 0.3 - SIDE.x * 0.22, c.H(ax, az) + 1.12, az + TO_TREE.y * 0.3 - SIDE.y * 0.22);
  rg.rotation.y = FACE_TREE - 0.15;
  rg.rotation.x = 0.12;
  c.world.scene.add(rg);
  void aj;
  // Two Eleni down the street and an obelisk on the rim.
  const [h1x, h1z] = at(22, 3), [h2x, h2z] = at(30, -4);
  await figure(c, "askari", h1x, h1z, FACE_TREE + Math.PI, "Zombie_Walk_Fwd_Loop", 0.2, true, "hunter");
  await figure(c, "nyati", h2x, h2z, FACE_TREE + Math.PI + 0.4, "Sword_Regular_A", 0.5, true, "severer");
  const camAt = (hfov = 90, ads = 0) => {
    // Over the right shoulder, 2.5 m back (the controller's third-person rig); ADS pulls in to 1.2 m.
    const back = THREE.MathUtils.lerp(2.6, 1.9, ads), right = THREE.MathUtils.lerp(0.55, 1.05, ads);
    // Owner (14 Dec): the camera a little higher, so it is 0.35 m above the eye (1.95 m) and looks a touch down.
    const p: [number, number, number] = [ax - TO_TREE.x * back - SIDE.x * right, THREE.MathUtils.lerp(1.97, 1.75, ads), az - TO_TREE.y * back - SIDE.y * right];
    const [tx, tz] = at(18, 0.6);
    setCam(c, p, [tx, 1.15, tz], 60);
    void hfov;
  };
  return { rope, camAt, aj, rifle: rg };
}

/** Blood on the lens at health 100/60/35/15/5 and a hit. */
async function boardBlood(c: Ctx): Promise<Board> {
  const g = await gameplayView(c);
  const ov = createHealthOverlay();
  c.world.post.composer.addPass(ov.pass);
  const lens = createLens(c.camera, { hfov: 90, edgeWarp: true });
  return {
    frame(t, o) {
      g.camAt();
      lens.snap({ ads: 0, sprint: false });
      ov.setHealth((o.health as number) ?? 1);
      ov.setAspect(innerWidth / innerHeight);
      ov.set({ flash: (o.hit as number) ?? 0, pulse: (o.pulse as number) ?? 0.8, seed: 2.3, dir: o.hit ? [-1, 0] : [0, 0] });
      g.rope.update(t);
      render(c, t);
    },
  };
}

/** The lens: 75 / 90 / 110 horizontal, aiming down sights, sprint kick. */
async function boardLens(c: Ctx): Promise<Board> {
  const g = await gameplayView(c);
  const lens = createLens(c.camera, { hfov: 90, edgeWarp: true });
  c.world.post.composer.addPass(lens.warp);
  const hud = createHud();
  hud.el.querySelectorAll(".tl,.tr,.br,.compass,.souls").forEach((e) => ((e as HTMLElement).style.display = "none"));
  return {
    frame(t, o) {
      const ads = (o.ads as number) ?? 0;
      g.camAt(90, ads);
      lens.settings.hfov = (o.hfov as number) ?? 90;
      lens.snap({ ads, sprint: !!o.sprint });
      g.rope.update(t);
      render(c, t);
    },
  };
}

/** The HUD over play, with the nav arrow floating ahead of Ajire. */
async function boardHud(c: Ctx): Promise<Board> {
  const g = await gameplayView(c);
  const lens = createLens(c.camera, { hfov: 90, edgeWarp: true });
  // Nav arrow: a small gold arrow, bobbing ahead of Ajire, pointing the way.
  const shape = new THREE.Shape(); shape.moveTo(0, 0.09); shape.lineTo(0.06, 0); shape.lineTo(0.022, 0); shape.lineTo(0.022, -0.07); shape.lineTo(-0.022, -0.07); shape.lineTo(-0.022, 0); shape.lineTo(-0.06, 0); shape.lineTo(0, 0.09);
  const arrow = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004 }),
    new THREE.MeshStandardMaterial({ color: "#f2b450", emissive: "#f2a030", emissiveIntensity: 2.2, metalness: 0.5, roughness: 0.3 }));
  // Tilted up toward the camera so its face reads from behind Ajire (a flat arrow is edge-on from 2 m up).
  arrow.rotation.x = -Math.PI / 2 + 0.75;
  const holder = new THREE.Group(); holder.add(arrow);
  // Owner (14 Dec): the arrow must be visible and a little higher. BRIEF says 20 cm ahead, which the body hides from the
  // third-person camera, so it floats 2.4 m ahead and 0.7 m to the side away from the camera's shoulder, at 1.3 m
  // (waist to chest height), where it clears his head and headdress in the frame.
  const ap = g.aj.root.position.clone().add(new THREE.Vector3(TO_TREE.x * 2.4 - SIDE.x * 0.7, 1.3, TO_TREE.y * 2.4 - SIDE.y * 0.7));
  arrow.scale.setScalar(2.1);
  holder.position.copy(ap);
  holder.rotation.y = FACE_TREE + Math.PI + 0.45; // its tip (−z) points up the street toward the next knot, a little left
  // A soft gold halo behind it.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color("#ffb347").multiplyScalar(1.6), transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  halo.scale.setScalar(0.62);
  holder.add(halo);
  c.world.scene.add(holder);
  const hud = createHud();
  hud.setSouls(14, 78);
  hud.setVillage(0.38);
  hud.setHealth(72, 40);
  hud.setStamina(0.64);
  hud.setNodes(true, true);
  hud.setAmmo(18, 96, "Keeper's rifle");
  const yaw = Math.atan2(TO_TREE.x, -TO_TREE.y);
  const E1 = layout.buildings.find((b) => b.id === "E1")!;
  hud.setCompass(yaw, [
    { yaw: Math.atan2(E1.pos[0] - SPAWN.x, -(E1.pos[1] - SPAWN.y)), icon: "⌂" },
    { yaw: Math.atan2(layout.deepWell[0] - SPAWN.x, -(layout.deepWell[1] - SPAWN.y)), icon: "◉", color: "#7ab8ff" },
    { yaw: yaw + 0.5, icon: "✦", color: "#a86bff" },
  ]);
  hud.minimap(SPAWN.x, SPAWN.y, yaw, { C9: "#f2b450", C12: "#f2b450", C7: "#d94a2a", E4: "#111" });
  hud.prompts([["E", "Tie Knot"], ["E", "Drag Line", true], ["R", "Repair Line"]]);
  hud.subtitle("Griot", "The Elder's house is past the market. Knot it before they smell it.");
  hud.toast("Knot tied", "The house of Adeyemi is sealed · 4 souls safe");
  hud.feed(["Ajire ✕ <b>Hunter</b>", "Askari ✕ <b>Nestling</b>"]);
  hud.hitMarker(true);
  hud.damageNumber(innerWidth * 0.58, innerHeight * 0.4, 34);
  // Small health bars over the two Eleni down the street (IFE style), projected each frame.
  const heads = [at(22, 3), at(30, -4)].map(([x, z], i) => new THREE.Vector3(x, c.H(x, z) + (i ? 2.2 : 2.05), z));
  let skin = "";
  return {
    frame(t, o) {
      const want = (o.skin as SkinId) ?? "ori";
      if (want !== skin) { hud.setSkin(want); skin = want; }
      g.camAt();
      lens.snap({});
      holder.position.y = ap.y + Math.sin(t * 4) * 0.03;
      g.rope.update(t);
      c.camera.updateMatrixWorld();
      hud.enemies(heads.map((h, i) => { const p = h.clone().project(c.camera); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight, hp: i ? 0.35 : 0.8 }; }));
      render(c, t);
    },
  };
}

/** Top-down view (Tab): knots by state over the whole village, the Line, Ajire and the Eleni. */
async function boardTop(c: Ctx): Promise<Board> {
  const ids = layout.linePath;
  const pos = (id: string): [number, number] => (id === "acacia" ? [0, 0] : id === "well" ? (layout.deepWell as [number, number]) : (layout.buildings.find((b) => b.id === id)!.pos as [number, number]));
  const path = smoothPath(ids.map(pos), 2);
  // In the top-down view the Line is drawn as a wide glowing band (a rope is too thin to read from 300 m).
  const band = createScar(path, c.H, 3.2);
  band.uniforms.uGain.value = 3.5;
  c.world.scene.add(band.mesh);
  const state: Record<string, string> = {};
  ids.forEach((id, i) => { if (id === "acacia" || id === "well") return; state[id] = i < 8 ? "gold" : i < 10 ? "red" : i === 10 ? "black" : "grey"; });
  const col = { gold: "#ffb347", red: "#ff3a1a", black: "#050505", grey: "#9a958c" } as const;
  for (const b of layout.buildings) {
    const s = state[b.id] ?? "grey";
    const ring = new THREE.Mesh(new THREE.RingGeometry(b.size * 0.65, b.size * 0.65 + 2.2, 40), new THREE.MeshBasicMaterial({
      color: new THREE.Color(col[s as keyof typeof col]).multiplyScalar(s === "black" ? 1 : s === "grey" ? 1.2 : 4), transparent: true, opacity: 0.95, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 5;
    put(c, ring, b.pos[0], b.pos[1], 0, 0.5);
  }
  // Ajire (gold chevron) and the Eleni (violet).
  const chev = new THREE.Mesh(new THREE.ConeGeometry(3, 7, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff0c8").multiplyScalar(3) }));
  chev.rotation.x = -Math.PI / 2;
  const cg = new THREE.Group(); cg.add(chev); put(c, cg, 48, 66, Math.PI + 0.6, 1.5);
  for (const [x, z] of [[-90, -60], [-100, -40], [-30, 60], [150, -150], [120, -60], [-150, 160], [-160, 120], [10, 120]] as Array<[number, number]>) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color("#b46bff").multiplyScalar(4) }));
    put(c, d, x, z, 0, 1.5);
  }
  for (const [x, z] of layout.obelisks) put(c, obelisk(), x, z);
  return {
    frame(t) {
      setCam(c, [0, 330, 60], [0, 0, -5], 52);
      c.world.setHaze(0.15);
      band.update(t);
      render(c, t);
    },
  };
}

// ---- the hut set (opening film; dagger board) --------------------------------------------------------------------
async function hutSet(c: Ctx) {
  const O = new THREE.Vector3(0, 420, 0);
  const g = new THREE.Group();
  g.position.copy(O);
  c.world.scene.add(g);
  // Daylight off: the hut is lit by its lamp and the door.
  c.world.sky.sun.intensity = 0; c.world.sky.hemi.intensity = 0.06;
  c.world.scene.environmentIntensity = 0.05;
  c.world.post.setGrade({ crush: 0.05, contrast: 1.18, saturation: 1.05, vignette: 0.55, grain: 0.05 });
  c.world.post.setExposure(1.0);
  c.world.setHaze(0);
  const mud = (base: string, scale: number) => {
    const m = new THREE.MeshStandardMaterial({ color: base, roughness: 0.95, side: THREE.BackSide });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vW; float hh(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float n = n3(vW * ${scale.toFixed(1)}) * 0.5 + n3(vW * ${(scale * 3.1).toFixed(1)}) * 0.3 + n3(vW * ${(scale * 9.0).toFixed(1)}) * 0.2;
          diffuseColor.rgb *= 0.62 + 0.6 * n;`);
    };
    return m;
  };
  const R = 3.3;
  // Walls with the door gap facing +Z; floor; thatch cone; rafters.
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.3, 64, 4, true, 0.28, Math.PI * 2 - 0.56), mud("#7a4c30", 1.6));
  wall.position.y = 1.15;
  wall.rotation.y = Math.PI / 2 - Math.PI / 2;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), mud("#5e3d28", 2.2));
  (floor.material as THREE.MeshStandardMaterial).side = THREE.FrontSide;
  floor.rotation.x = -Math.PI / 2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(R + 0.4, 2.6, 64, 6, true), mud("#3e2a18", 0.9));
  roof.position.y = 2.3 + 1.3 - 0.2;
  for (const m of [wall, floor, roof]) { m.receiveShadow = true; m.castShadow = true; g.add(m); }
  const wood = new THREE.MeshStandardMaterial({ color: "#3a2616", roughness: 0.8 });
  // Rafters from the wall top to the apex.
  const apex = new THREE.Vector3(0, 4.45, 0);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, foot = new THREE.Vector3(Math.sin(a) * R, 2.25, Math.cos(a) * R);
    const d = apex.clone().sub(foot), len = d.length();
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, len, 6), wood);
    r.position.copy(foot).addScaledVector(d, 0.5);
    r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    r.castShadow = true;
    g.add(r);
  }
  // Woven sleeping mat.
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const x2 = cv.getContext("2d")!;
  for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { x2.fillStyle = (i + j) % 2 ? "#8a6a3a" : "#a8844a"; if ((i % 8 === 3 || j % 8 === 3) && (i + j) % 2) x2.fillStyle = "#6a2a18"; x2.fillRect(i * 8, j * 8, 8, 8); }
  const mt = new THREE.CanvasTexture(cv); mt.colorSpace = THREE.SRGBColorSpace; mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.repeat.set(3, 1.4);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.035, 0.95), new THREE.MeshStandardMaterial({ map: mt, roughness: 0.9 }));
  mat.position.set(-0.6, 0.02, -0.9);
  mat.receiveShadow = true;
  g.add(mat);
  // Props from the village: pots, a crate as the cabinet.
  const load = async (f: string, h: number, x: number, z: number, ry = 0) => {
    const s = (await gltfLoader(c.renderer).loadAsync(`./assets/props/${f}.glb`)).scene;
    const b = new THREE.Box3().setFromObject(s), sz = b.getSize(new THREE.Vector3());
    s.scale.multiplyScalar(h / sz.y);
    const b2 = new THREE.Box3().setFromObject(s);
    s.position.set(x, -b2.min.y, z); s.rotation.y = ry;
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; } });
    g.add(s);
    return s;
  };
  await load("pot", 0.55, 2.3, -1.6); await load("pot", 0.38, 2.6, -1.0, 1); await load("jar", 0.5, -2.5, 1.0);
  await load("crate", 0.75, 1.9, 0.9, 0.5);
  // The box under the cabinet (dagger board and film shot 5): an old wooden box with brass corners, lid open.
  const box = new THREE.Group();
  const bw = new THREE.MeshStandardMaterial({ color: "#4a2e1a", roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: "#a8823c", metalness: 0.8, roughness: 0.4 });
  const sides = [[0.5, 0.18, 0.02, 0, 0.09, 0.15], [0.5, 0.18, 0.02, 0, 0.09, -0.15], [0.02, 0.18, 0.3, 0.24, 0.09, 0], [0.02, 0.18, 0.3, -0.24, 0.09, 0], [0.5, 0.02, 0.3, 0, 0.01, 0]];
  for (const [w, h, d, x, y, z] of sides) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bw); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; box.add(m); }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.32), bw);
  lid.position.set(0, 0.2, -0.16 - 0.12); lid.rotation.x = -1.9; lid.position.set(0, 0.32, -0.17);
  box.add(lid);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.19, 0.04), brass); m.position.set(sx * 0.235, 0.095, sz * 0.145); box.add(m); }
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.02, 0.24), new THREE.MeshStandardMaterial({ color: "#5a1414", roughness: 0.95 }));
  cloth.position.y = 0.1; box.add(cloth);
  box.position.set(1.3, 0, 1.35); box.rotation.y = -0.6;
  g.add(box);
  // Lamp: a clay oil lamp with a flame, the hut's key light.
  const lampBody = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10), new THREE.MeshStandardMaterial({ color: "#7a4a2a", roughness: 0.8 }));
  lampBody.scale.y = 0.55; lampBody.position.set(0.4, 0.04, -0.2);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb060").multiplyScalar(12) }));
  flame.scale.y = 2.2; flame.position.set(0.44, 0.1, -0.2);
  const lamp = new THREE.PointLight("#ff9a50", 26, 11, 2);
  lamp.position.set(0.44, 0.22, -0.2);
  lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.002; lamp.shadow.radius = 4;
  // A low warm bounce off the floor so the far wall is not black.
  const bounce = new THREE.PointLight("#c07040", 3, 7, 2);
  bounce.position.set(0, 1.2, 0);
  g.add(lampBody, flame, lamp, bounce);
  // The door: a cloth curtain with daylight behind it.
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.9, 8, 8), new THREE.MeshStandardMaterial({ color: "#6a3020", roughness: 0.95, side: THREE.DoubleSide, emissive: "#ffd8a0", emissiveIntensity: 0.15 }));
  curtain.position.set(0, 0.95, R - 0.02);
  const dayDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff2dc").multiplyScalar(3) }));
  dayDoor.position.set(0, 1.0, R + 0.4); dayDoor.rotation.y = Math.PI;
  const doorLight = new THREE.SpotLight("#cfe0ff", 4, 7, 0.7, 0.8, 1.5);
  doorLight.position.set(0, 1.4, R + 0.2); doorLight.target.position.set(0, 0, 0);
  g.add(curtain, dayDoor, doorLight, doorLight.target);
  return {
    origin: O, group: g, box, curtain, lamp, flame, dayDoor, doorLight, mat,
    update(t: number) { lamp.intensity = 26 * (0.92 + 0.08 * Math.sin(t * 13) * Math.sin(t * 7.3)); flame.scale.y = 2.2 + 0.3 * Math.sin(t * 17); },
  };
}

/** The opening film, shot by shot (BRIEF §3). */
async function boardFilm(c: Ctx): Promise<Board> {
  const set = await hutSet(c);
  const O = set.origin;
  // Ajire on the mat (option A), lying on his back, head toward the wall; Griot (painted mannequin, stand-in) kneels by him.
  const aj = await createWarrior(c.renderer);
  const ai = aj.mixer.clipAction(aj.clips.find((k) => k.name === "Idle") ?? aj.clips[0]); ai.play(); aj.mixer.setTime(0.2);
  const lie = new THREE.Group();
  aj.root.rotation.x = -Math.PI / 2;
  lie.add(aj.root);
  lie.rotation.y = Math.PI / 2;
  lie.position.set(O.x + 0.3, O.y + 0.2, O.z - 0.9);
  c.world.scene.add(lie);
  const griot = await createFigure(c.renderer, c.clips, "griot");
  griot.pose("Idle_A", 0.8);
  griot.root.position.set(O.x - 1.15, O.y, O.z - 0.05);
  griot.root.rotation.y = Math.PI + 0.35;
  c.world.scene.add(griot.root);
  c.world.scene.updateMatrixWorld(true);
  const gHead = new THREE.Vector3().setFromMatrixPosition(griot.bones["head"].matrixWorld).add(new THREE.Vector3(0, 0.08, 0));
  const ajHeadBone = aj.bones["mixamorigHead"] ?? aj.bones["mixamorig:Head"];
  const ajHead = ajHeadBone ? new THREE.Vector3().setFromMatrixPosition(ajHeadBone.matrixWorld) : new THREE.Vector3(O.x - 1.4, O.y + 0.3, O.z - 0.9);
  c.world.post.setExposure(1.9);
  const dagger = createDagger("leaf");
  dagger.root.position.set(O.x + 1.3, O.y + 0.135, O.z + 1.35);
  dagger.root.rotation.set(-Math.PI / 2, 0, -0.6 + Math.PI / 2);
  c.world.scene.add(dagger.root);

  // Eyelids and blur for shot 1 (a pass after the grade).
  const eye = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uOpen: { value: 1 }, uBlur: { value: 0 }, uAspect: { value: 16 / 9 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uOpen, uBlur, uAspect; varying vec2 vUv;
      void main(){
        vec3 c = vec3(0.0); float w = 0.0;
        for (int i = -4; i <= 4; i++) for (int j = -4; j <= 4; j++){ vec2 o = vec2(float(i), float(j)) * uBlur * 0.004; float k = exp(-float(i*i + j*j) / 10.0); c += texture2D(tDiffuse, vUv + o).rgb * k; w += k; }
        c /= w;
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        float lid = abs(p.y) - uOpen * 0.55 * (1.0 - pow(abs(p.x) / (0.95 * uAspect * 0.5), 2.0));
        float m = 1.0 - smoothstep(-0.05, 0.08, lid);
        gl_FragColor = vec4(c * m * vec3(1.0, 0.92, 0.88), 1.0);
      }`,
  });
  eye.enabled = false;
  c.world.post.composer.addPass(eye);
  const white = label("", "inset:0;background:#fff8ee;opacity:0");
  const sub = label("", "left:50%;bottom:9%;transform:translateX(-50%);text-align:center;font:500 22px/1.35 Georgia,serif;max-width:60%");
  const letter = label(`<div style="background:#e9dcc0;color:#2a1a10;text-shadow:none;padding:34px 42px;border-radius:3px;box-shadow:0 20px 60px #000c;font:500 20px/1.55 Georgia,serif;max-width:560px">
    <div style="font:700 12px/1 system-ui;letter-spacing:.24em;color:#7a4a20;margin-bottom:14px">VALIN'S LETTER</div>
    My son, I was a Line-Keeper. I fought my whole life to protect the Line. Now it is yours. Under the cabinet in this room is my box.
    Open it. Take what is inside. When you hold it, you become a Keeper.<div style="text-align:right;margin-top:16px;font-size:13px;opacity:.7">click to close</div></div>`,
    "left:50%;top:50%;transform:translate(-50%,-50%);opacity:0");
  const say = (who: string, line: string) => (sub.innerHTML = who ? `<small style="display:block;font:700 11px/1 system-ui;letter-spacing:.22em;color:#f2b450;margin-bottom:6px">${who.toUpperCase()}</small>${line}` : "");

  return {
    frame(t, o) {
      const shot = (o.shot as number) ?? 1;
      eye.enabled = shot === 1;
      white.style.opacity = shot === 6 ? "0.82" : "0";
      letter.style.opacity = shot === 4 ? "1" : "0";
      set.curtain.visible = shot !== 6;
      dagger.setGlow(shot === 5 ? 1.2 : 0.6);
      say("", "");
      const cam = (p: [number, number, number], a: [number, number, number], fov: number) => {
        c.camera.position.set(O.x + p[0], O.y + p[1], O.z + p[2]); c.camera.lookAt(O.x + a[0], O.y + a[1], O.z + a[2]);
        c.camera.fov = fov; c.camera.updateProjectionMatrix();
      };
      const look = (p: THREE.Vector3, a: THREE.Vector3, fov: number) => { c.camera.position.copy(p); c.camera.lookAt(a); c.camera.fov = fov; c.camera.updateProjectionMatrix(); };
      if (shot === 1) { const e = ajHead.clone().add(new THREE.Vector3(0, 0.12, 0)); look(e, gHead.clone().add(new THREE.Vector3(0, -0.05, 0)), 55); eye.uniforms.uOpen.value = 0.5; eye.uniforms.uBlur.value = 1.4; eye.uniforms.uAspect.value = innerWidth / innerHeight; say("Griot", "He's alive."); }
      if (shot === 2) { const d = ajHead.clone().sub(gHead).setY(0).normalize(); look(gHead.clone().addScaledVector(d, 0.85).add(new THREE.Vector3(0.1, -0.08, 0)), gHead.clone().add(new THREE.Vector3(0, -0.1, 0)), 40); say("Griot", "Twenty years, Ajire. Twenty years I fed you and kept you, and the village waited."); }
      if (shot === 3) { cam([1.7, 1.5, 1.6], [-0.7, 0.45, -0.7], 62); say("Griot", "The Eleni came a month after your mother died. The Line is broken. Your people sleep."); }
      if (shot === 4) { cam([1.6, 1.4, 1.2], [0, 0.6, 2.6], 55); }
      if (shot === 5) { cam([1.0, 0.55, 1.95], [1.3, 0.05, 1.35], 40); }
      if (shot === 6) { cam([0.3, 1.5, 0.6], [0, 1.1, 3.3], 60); }
      set.update(t);
      render(c, t);
    },
  };
}

/** Film shot 7: outside at dawn, the shifted Line at Ajire's feet, the controls fading in. */
async function boardOutside(c: Ctx): Promise<Board> {
  c.world.useLook(DAWN);
  const path = firstStretch();
  const scar = createScar(path, c.H, 0.8);
  scar.uniforms.uGain.value = 0.6;
  const sp = shiftedPath(path, 7, 2.4, 4);
  const shifted = createLine(sp.map(([x, z, l]) => new THREE.Vector3(x, c.H(x, z) + l, z)));
  shifted.setHealth((s) => 0.5 + 0.25 * Math.sin(s * 0.7));
  c.world.scene.add(scar.mesh, shifted.mesh);
  await ajireA(c, ...at(-0.5, 0.6), FACE_TREE + 0.2);
  label(`<div style="display:flex;gap:18px;opacity:.75;font:600 14px/1 system-ui;letter-spacing:.06em">
    <span><b style="background:#efe6d6;color:#140f0b;padding:4px 7px;border-radius:3px;text-shadow:none">W A S D</b> move</span>
    <span><b style="background:#efe6d6;color:#140f0b;padding:4px 7px;border-radius:3px;text-shadow:none">Mouse</b> look</span>
    <span><b style="background:#efe6d6;color:#140f0b;padding:4px 7px;border-radius:3px;text-shadow:none">Hold E</b> drag the Line</span></div>`, "left:50%;bottom:7%;transform:translateX(-50%)");
  label(`<small style="display:block;font:700 11px/1 system-ui;letter-spacing:.22em;color:#f2b450;margin-bottom:6px">GRIOT</small><span style="font:500 21px/1.35 Georgia,serif">Your mother laid this line. The attack shifted it. Pull it back, Ajire.</span>`, "left:50%;bottom:14%;transform:translateX(-50%);text-align:center;max-width:60%");
  return {
    frame(t) {
      const [x, z] = at(-2.6, -2.4), [tx, tz] = at(8, 0.6);
      setCam(c, [x, 1.9, z], [tx, 0.4, tz], 58);
      shifted.update(t); scar.update(t);
      render(c, t);
    },
  };
}

/** Families appear: glowing silhouettes step out of a sealed house and fade (golden hour). */
async function boardFamilies(c: Ctx): Promise<Board> {
  const h = layout.buildings.find((b) => b.id === "C9")!;
  const toC = new THREE.Vector2(-h.pos[0], -h.pos[1]).normalize();
  const door = new THREE.Vector2(h.pos[0], h.pos[1]).addScaledVector(toC, h.size / 2 + 0.6);
  const side = new THREE.Vector2(-toC.y, toC.x);
  const ghost = (k: number) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uK: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        varying vec3 vN, vV; varying float vY;
        void main(){
          #include <skinbase_vertex>
          #include <begin_vertex>
          #include <beginnormal_vertex>
          #include <skinnormal_vertex>
          #include <skinning_vertex>
          vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); vV = -mv.xyz; vY = position.y;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uK; varying vec3 vN, vV; varying float vY;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          vec3 c = vec3(1.0, 0.6, 0.2) * (0.12 + 1.9 * f) * uK * smoothstep(0.0, 0.4, vY);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    return m;
  };
  const fam: Array<[number, number, number, number, string]> = [[0.2, 0.8, 1.0, 1.0, "Idle_A"], [-0.8, 2.0, 0.95, 0.75, "Yes"], [0.9, 2.5, 0.62, 0.6, "Idle_A"], [-0.2, 3.8, 0.92, 0.35, "Idle_FoldArms_Loop"]];
  for (const [s, f, sc, k, clip] of fam) {
    const fg = await createFigure(c.renderer, c.clips, "ajire-mannequin", false);
    fg.pose(clip, 0.3 + s);
    fg.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.material = ghost(k); m.castShadow = false; } else if ((o as THREE.Mesh).isMesh) o.visible = false; });
    const p = door.clone().addScaledVector(toC, f).addScaledVector(side, s);
    put(c, fg.root, p.x, p.y, yawTo(toC.x, toC.y));
    fg.root.scale.setScalar(sc);
  }
  // The knot at the door, gold.
  const path = smoothPath([[door.x - side.x * 6 + toC.x * 2, door.y - side.y * 6 + toC.y * 2], [door.x + toC.x * 1.2, door.y + toC.y * 1.2], [door.x + side.x * 7 + toC.x * 3, door.y + side.y * 7 + toC.y * 3]], 0.3);
  const rope = createLine(drape(path, c.H));
  c.world.scene.add(rope.mesh);
  return {
    frame(t) {
      const cp = door.clone().addScaledVector(toC, 7.5).addScaledVector(side, 2.6);
      setCam(c, [cp.x, 1.6, cp.y], [door.x + toC.x * 1.5, 1.2, door.y + toC.y * 1.5], 50);
      rope.update(t);
      render(c, t);
    },
  };
}

/** The day as the progress bar: dawn → midday → golden hour, the same view. */
async function boardDay(c: Ctx): Promise<Board> {
  return {
    frame(t, o) {
      const k = (o.k as number) ?? 0;
      c.world.useLook(lerpLook(DAWN, LOOKS[0], k));
      setCam(c, [-112, 4, 26], [30, 6, -6], 58);
      render(c, t);
    },
  };
}

/** Mode select (BRIEF §8): Reclaim, Daily Seed, Endless, over the live village. */
async function boardModes(c: Ctx): Promise<Board> {
  const card = (img: string, title: string, line: string, badge: string) => `
    <div style="width:300px;background:rgba(14,11,9,.62);border:1px solid rgba(242,180,80,.35);border-radius:8px;overflow:hidden;backdrop-filter:blur(8px)">
      <div style="height:168px;background:url(/docs/plan/img/p0/${img}.jpg) center/cover"></div>
      <div style="padding:14px 16px 18px"><div style="font:700 11px/1 system-ui;letter-spacing:.22em;color:#f2b450">${badge}</div>
      <div style="font:700 26px/1.2 Georgia,serif;margin:6px 0 6px;color:#fff3dc">${title}</div><div style="font:500 14px/1.4 system-ui;opacity:.85">${line}</div></div></div>`;
  label(`<div style="text-align:center;margin-bottom:26px"><div style="font:700 12px/1 system-ui;letter-spacing:.3em;color:#f2b450">CHOOSE HOW TO PLAY</div></div>
    <div style="display:flex;gap:22px">${card("film_7", "Reclaim", "The main run. Knot every house, carry the Line to the Well, wake the village. 15–30 minutes.", "STORY")}
    ${card("topdown", "Daily Seed", "Today's houses, routes and obelisks, the same for everyone. Souls saved and time on the board.", "ONE A DAY")}
    ${card("eleni", "Endless", "After a win the Eleni keep coming, in waves that grow. How long does the Line hold?", "AFTER A WIN")}</div>`,
    "left:50%;top:50%;transform:translate(-50%,-50%)");
  return {
    frame(t) {
      setCam(c, [150, 40, 150], [-40, 0, -60], 40);
      c.world.setHaze(0.6);
      render(c, t);
    },
  };
}

/** Graphics look options: the current look (A) against the two stylized looks, in three views (play, village, hero). */
async function boardLooks(c: Ctx): Promise<Board> {
  const g = await gameplayView(c);
  const looks: Record<string, typeof LOOKS[number]> = { now: LOOKS[0], s1: STYLIZED[0], s2: STYLIZED[1] };
  let cur = "";
  const [ax, az] = at(0.5, 1.6);
  return {
    frame(t, o) {
      const want = (o.look as string) ?? "now";
      if (want !== cur) { c.world.useLook(looks[want]); cur = want; }
      const view = (o.view as string) ?? "play";
      c.world.setHaze(1);
      g.rifle.visible = view !== "hero"; // placed in the world for the back view only
      if (view === "play") g.camAt();
      else if (view === "village") setCam(c, [-112, 4, 26], [30, 6, -6], 58);
      else { // hero: in front of Ajire, three-quarter, full figure
        const p: [number, number, number] = [ax + TO_TREE.x * 3.4 + SIDE.x * 1.3, 1.45, az + TO_TREE.y * 3.4 + SIDE.y * 1.3];
        setCam(c, p, [ax, 1.05, az], 42);
      }
      g.rope.update(t);
      render(c, t);
    },
  };
}

/** Ajire's HUD portrait: his face (option A, the African Warrior) in the sunset key light against a dark backdrop. */
async function boardPortrait(c: Ctx): Promise<Board> {
  const [x, z] = [-40, 30];
  const sd = sunDirection(c.world.look);
  const yaw = Math.atan2(sd.x, sd.z) - 0.55; // three-quarter: the low sun rakes across his face
  const w = await ajireA(c, x, z, yaw, "Idle", 0.4);
  const head = w.bones["mixamorigHead"] ?? w.bones["mixamorig:Head"];
  // A dark warm backdrop 1.6 m behind him.
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color("#1a0d08") }));
  c.world.scene.add(bd);
  const rim = new THREE.DirectionalLight("#ff9a5a", 2.2);
  c.world.scene.add(rim, rim.target);
  return {
    frame(t) {
      w.root.updateMatrixWorld(true);
      const hp = head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.1, 0)); // the face, below the bone
      const f = new THREE.Vector3(Math.sin(yaw + 0.35), 0, Math.cos(yaw + 0.35));
      c.camera.position.copy(hp).addScaledVector(f, 1.3).add(new THREE.Vector3(0, 0.03, 0));
      c.camera.lookAt(hp.x, hp.y, hp.z);
      c.camera.fov = 26; c.camera.updateProjectionMatrix();
      bd.position.copy(hp).addScaledVector(f, -1.6); bd.lookAt(c.camera.position);
      rim.position.copy(hp).add(new THREE.Vector3(-f.z * 2, 1.2, f.x * 2).addScaledVector(f, -2)); rim.target.position.copy(hp);
      c.world.setHaze(0);
      render(c, t);
    },
  };
}

export async function start(p: URLSearchParams): Promise<void> {
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 9000);
  const world = await createWorld(renderer, camera, { look: 0 });
  renderer.info.autoReset = false;
  const clips = await loadClips(renderer, ["./assets/chars/mannequin.glb", "./assets/anim/ual2.glb"]);
  const c: Ctx = { renderer, camera, world, H: world.terrain.heightAt, clips };
  const name = p.get("board") ?? "line";
  const boards: Record<string, () => Promise<Board>> = {
    line: () => boardLine(c), dagger: () => boardDagger(c), ajire: () => boardAjire(c), guards: () => boardGuards(c), eleni: () => boardGuards(c, true),
    blood: () => boardBlood(c), lens: () => boardLens(c), hud: () => boardHud(c), topdown: () => boardTop(c), film: () => boardFilm(c),
    outside: () => boardOutside(c), families: () => boardFamilies(c), day: () => boardDay(c), modes: () => boardModes(c),
    portrait: () => boardPortrait(c), looks: () => boardLooks(c),
  };
  const board = await boards[name]();
  addEventListener("resize", () => world.setSize(innerWidth, innerHeight));
  exposeCapture({
    frame: (t, o) => board.frame(t, o ?? {}),
    info: () => ({ board: name, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, clips: clips.size }),
  });
  if (!p.has("capture")) {
    const o = JSON.parse(p.get("o") || "{}");
    const t0 = performance.now();
    renderer.setAnimationLoop(() => board.frame((performance.now() - t0) / 1000, o));
  }
}
