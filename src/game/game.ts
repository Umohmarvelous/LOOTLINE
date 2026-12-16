// The game (Phase 1 "core feel", BRIEF §13, plus the §12b screens). Boot → menu (Ajire on show) → mode → play.
// Ajire (the African Warrior, owner's pick A) with the pistol and Valin's leaf dagger; the over-the-shoulder camera 0.35 m
// above the eye at the owner's 90° lens (aim pulls in, sprint kicks out); the Line door to door (bind, cut, mend,
// Thread); Hunters, Severers and Whisperers; health on the lens (version 3); the H3 Herald's Shield HUD; the nav arrow.
// Phase 1's goal: bind every stretch, keep the Line whole, tie the Final Knot at the Deep Well. Death ends the run.
import * as THREE from "three";
import { createRenderer } from "../render/renderer";
import { createWorld } from "../world/world";
import type { Collider } from "../world/village";
import layout from "../world/layout.json";
import { createInput } from "./input";
import { Controller, MOVE } from "./controller";
import { createPlayer, type Player } from "./player";
import { createLens } from "./lens";
import { createHealthOverlay } from "../fx/health";
import { createHud } from "./hud";
import { createLinePlay, type LinePlay, type Stretch, type Wound } from "./lineplay";
import { createEleni, NAMES, type Kind, type Eleni } from "./enemies";
import { createNav } from "./nav";
import { createDepth } from "./depth";
import { GUARDS } from "./guards";
import type { GuardKind } from "../fx/figures";
import { createScreens, type RunResult } from "./screens";
import { loadSettings, loadProfile, saveProfile, levelOf, type Settings } from "./settings";
import { LOD } from "../world/lodbatch";
import { createSkyState } from "./skystate";
import { createFilm } from "./film";
import { createFamilies, type Families } from "./families";
import { createEchoFigure, loadEcho, saveEcho, ECHO_TURNS, type EchoSave } from "./echoes";
import { dailyPlan, dayKey } from "./seed";
import { submitDaily, topDaily, hostControls, ready as ogReady } from "./board";
import { lineOf, SCRIPT } from "./griot";
import { glyphArrow } from "../fx/glyphs";
import { createAudio } from "./audio";
import { keyName, type Action } from "./input";
import { createChapters, CHAPTERS, type ChapterId } from "./chapters";
import { createTips, TIPS } from "./tips";
import { createWheel, type WheelItem } from "./wheel";
import { installTheme } from "./theme";
import { loadGlb } from "../fx/skingear";
import { MYTHIC, KINDS } from "../fx/mythic";
import { createMothers } from "./mothers";
import credits from "../../CREDITS.md?raw";
import { createCrow } from "../fx/crow";
import { createHitArc } from "./hitarc";

const BODY_R = 0.34;
const RIM = 205;
const SENS = 0.0022;
// The machine gun (owner, 16 Dec: "the big machine gun from the old lootline game"): its numbers, rewritten here.
const MAG = 75, RESERVE = 225, RATE = 11, DMG = 28, HEAD_K = 1.5, RELOAD_S = 3.8, HIP = 0.055, ADS = 0.006, MOVE_SPREAD = 0.04, BLOOM = 0.007, RECOIL = 0.022, GUN_SPEED = 0.82;

type State = "boot" | "menu" | "film" | "play" | "paused" | "dying" | "results" | "brief" | "tip";

export async function start(p: URLSearchParams): Promise<void> {
  const settings = loadSettings(), profile = loadProfile();
  const audio = createAudio();
  const renderer = createRenderer();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.08, 9000);
  let state: State = "boot";
  const input = createInput(renderer.domElement, () => { if (state === "play") pause(); });
  // Chapters and tip cards (Phase 4; docs/specs/chapters.md): made before the screens, which list the chapters.
  const chapters = createChapters();
  const tips = createTips();
  const wheel = createWheel();
  let overviewT = 0, wheelSaid = 0, releaseKey: string | null = null;
  const screens = createScreens({ input, settings, profile, credits: credits.replace(/[#*|`]/g, "").replace(/\n{3,}/g, "\n\n"), onSettings: (s) => applySettings(s), click: () => audio.ui(),
    chapters: () => chapters.cards(), lastChapter: () => chapters.progress.last,
    manual: () => ({
      now: chapters.now(),
      tips: Object.values(TIPS).map((t) => ({ icon: t.icon, title: t.title, body: t.body(K) })),
      guards: KINDS.map((k) => ({ name: `${GUARDS[k].name} · the ${GUARDS[k].chess}`, tag: MYTHIC[k].title, cost: GUARDS[k].cost, text: GUARDS[k].move })),
      lessons: depth.lessonsTaken(),
    }) });
  const K = (a: Action) => keyName(settings.binds[a]);

  // ---- boot: an honest bar over every file the loaders fetch ----
  let files = 0, done = 0, stage = "Raising the land";
  THREE.DefaultLoadingManager.onStart = (_u, l, t) => { done = l; files = t; screens.progress(done / Math.max(1, files), `${stage}… ${done}/${files}`); };
  THREE.DefaultLoadingManager.onProgress = (_u, l, t) => { done = l; files = t; screens.progress(0.92 * (done / Math.max(1, files)), `${stage}… ${done}/${files}`); };
  const world = await createWorld(renderer, camera, { look: Number(p.get("look") || 0), low: settings.quality === "low" }); // Low's lighter ground: read at start
  stage = "Waking Ajire";
  const H = world.terrain.heightAt, water = world.terrain.meta.water;
  const colliders: Collider[] = [...(world.village?.colliders ?? []), ...(world.dressing?.colliders ?? [])];
  const player: Player = await createPlayer(renderer, settings.dagger);
  // Griot as a crow (Meshy, CREDITS.md): she keeps beside his left shoulder (the camera rides over his right), a hand's breadth out and a little up,
  // always in the camera's view (owner, 16 Dec: "some centimetres apart… still seen on the camera"). She lags a
  // touch when he runs and banks into his turns.
  // Owner, 16 Dec: her wings beat all the time; she changes sides (left or right of him) now and then, and keeps
  // further off while he fights or is hit.
  const crowF = createCrow(renderer, 0.62), crow = crowF.root; crow.visible = false;
  const crowAt = new THREE.Vector3(), crowWant = new THREE.Vector3(), crowShoulder = new THREE.Vector3();
  let crowYaw = 0, crowInit = false, crowSide = -1, crowSideK = -1, crowSwapT = 9, crowFar = 0;
  const updateCrow = (dt: number, t: number) => {
    const on = state === "play" || state === "paused" || state === "tip" || state === "brief";
    crow.visible = on && crowF.ready; if (!crow.visible) { crowInit = false; return; }
    if (state === "play") {
      crowSwapT -= dt;
      if (crowSwapT <= 0) { crowSide = -crowSide; crowSwapT = 8 + Math.random() * 7; }
      const fight = run.sinceShot < 1.2 || run.t - run.lastHurt < 2.5;
      crowFar += ((fight ? 1 : 0) - crowFar) * Math.min(1, dt * 2.2);
    }
    crowSideK += (crowSide - crowSideK) * Math.min(1, dt * 1.6);
    const yaw = player.root.rotation.y;
    const sh = crowSideK < 0 ? player.bones.mixamorigLeftShoulder : player.bones.mixamorigRightShoulder;
    if (sh) sh.getWorldPosition(crowShoulder); else crowShoulder.copy(player.root.position).setY(player.root.position.y + 1.45);
    // Crossing behind his head (a swap) she rises a little so she never passes through him.
    const across = 1 - Math.abs(crowSideK), out = 0.55 + crowFar * 0.9, back = -0.12 - crowFar * 0.6 - across * 0.35;
    const sx = Math.cos(yaw) * -crowSideK, sz = -Math.sin(yaw) * -crowSideK;
    crowWant.copy(crowShoulder).add(new THREE.Vector3(sx * out, 0.3 + crowFar * 0.45 + across * 0.25 + Math.sin(t * 2.2) * 0.05, sz * out)).addScaledVector(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), back);
    if (!crowInit) { crowAt.copy(crowWant); crowYaw = yaw; crowInit = true; }
    crowAt.lerp(crowWant, Math.min(1, dt * 6));
    const dy = Math.atan2(Math.sin(yaw - crowYaw), Math.cos(yaw - crowYaw)); crowYaw += dy * Math.min(1, dt * 5);
    crow.position.copy(crowAt); crow.rotation.set(0.12 + Math.sin(t * 2.2 + 1) * 0.06, crowYaw, -dy * 0.6 + (crowSide - crowSideK) * 0.4);
    crowF.update(dt, 4.4 + crowFar * 1.5, 0.75);
  };
  world.scene.add(player.root); world.scene.add(crow);
  stage = "Laying the Line";
  let line: LinePlay = createLinePlay(world.scene, H, world.village?.doors ?? [], colliders);
  stage = "The Eleni stir";
  // The Eleni hold this proxy, so a new run's Line is the one they see.
  const lineProxy = new Proxy({} as LinePlay, { get: (_t, k) => (line as unknown as Record<string | symbol, unknown>)[k] });
  const nav = createNav(H, colliders);
  const eleni = await createEleni(renderer, world.scene, nav, lineProxy);
  const hud = createHud("herald");
  hud.show(false);
  const lens = createLens(camera, { hfov: settings.hfov, edgeWarp: settings.edgeWarp });
  const overlay = createHealthOverlay();
  world.post.composer.addPass(lens.warp);
  world.post.composer.addPass(overlay.pass);
  world.post.fxaa.enabled = false; // the lens-blood pass does FXAA (draw budget)
  const syncPx = () => { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); overlay.setPixels(s.x, s.y); };

  // ---- the spawn: at Ajire's hut door, facing the Acacia ----
  const hut = layout.buildings.find((b) => b.id === "A0")!;
  const toTree = new THREE.Vector2(-hut.pos[0], -hut.pos[1]).normalize();
  const hutR = colliders.find((c) => Math.hypot(c.x - hut.pos[0], c.z - hut.pos[1]) < 0.5)?.r ?? hut.size / 2;
  const spawn = new THREE.Vector3(hut.pos[0] + toTree.x * (hutR + 2.5), 0, hut.pos[1] + toTree.y * (hutR + 2.5));
  spawn.y = H(spawn.x, spawn.z);
  const pos = spawn.clone();

  // ---- collision (walls and trunks near Ajire) ----
  let near: Collider[] = [];
  const nearAt = new THREE.Vector2(1e9, 0);
  const refreshNear = () => {
    if (Math.hypot(pos.x - nearAt.x, pos.z - nearAt.y) < 4) return;
    nearAt.set(pos.x, pos.z);
    near = colliders.filter((c) => Math.hypot(c.x - pos.x, c.z - pos.z) < c.r + 16);
  };
  const pushOut = (x: number, z: number, pad = BODY_R) => {
    for (const c of near) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + pad;
      if (d < m && d > 1e-5) { x = c.x + (dx / d) * m; z = c.z + (dz / d) * m; }
    }
    return [x, z];
  };
  const R = layout.river;
  const inRiver = (x: number, z: number) => Math.abs(x - (R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander)) < R.width / 2 + 2;
  const walkable = (x: number, z: number) => {
    if (Math.hypot(x, z) > RIM) return false;
    const h = H(x, z);
    if (inRiver(x, z) && h < water - 0.55) return false;
    const step = Math.hypot(x - pos.x, z - pos.z);
    return !(h - pos.y > 0.08 && (h - pos.y) / Math.max(step, 1e-3) > 1.1);
  };
  const moveTo = (dx: number, dz: number) => {
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      const [x, z] = pushOut(pos.x + mx, pos.z + mz);
      if (walkable(x, z)) { pos.x = x; pos.z = z; return; }
    }
  };
  const ctl = new Controller(H, moveTo);
  ctl.pos = pos;
  const faceSpawn = () => { ctl.facing = Math.atan2(toTree.x, toTree.y); ctl.yaw = ctl.viewYaw = ctl.facing + Math.PI; ctl.pitch = ctl.viewPitch = 0.1; };
  faceSpawn();

  // ---- effects: muzzle flash (one light, always present), tracers, sparks ----
  const flashLight = new THREE.PointLight("#ffc070", 0, 9, 2);
  world.scene.add(flashLight);
  const glowTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const muzzleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color("#ffd08a").multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  muzzleSprite.scale.setScalar(0.45); muzzleSprite.visible = false; world.scene.add(muzzleSprite);
  const tracerGeo = new THREE.BoxGeometry(0.018, 0.018, 1); tracerGeo.translate(0, 0, 0.5);
  const tracers = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe0a0").multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.visible = false; world.scene.add(m); return { m, t: 0 };
  });
  let tracerI = 0;
  // Sparks are pooled, never disposed (Phase 4 speed pass): disposing the last one released its shader program, so the
  // next spark compiled it again mid-fight (a 0.5–1.5 s stall).
  const sparks: Array<{ s: THREE.Sprite; t: number; v: THREE.Vector3 }> = [];
  const sparkFree: THREE.Sprite[] = [];
  const spark = (p0: THREE.Vector3, col: string, n = 6, size = 0.12) => {
    for (let i = 0; i < n; i++) {
      const s = sparkFree.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      (s.material as THREE.SpriteMaterial).color.set(col).multiplyScalar(2.5); (s.material as THREE.SpriteMaterial).opacity = 1;
      s.position.copy(p0); s.scale.setScalar(size * (0.6 + Math.random())); world.scene.add(s);
      sparks.push({ s, t: 0, v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(4) });
    }
  };

  // ---- nav arrow (Phase 0 design, raised: 2.4 m ahead on the camera's side, 1.3 m up) ----
  // Owner, 15 Dec: "The arrows should be the glyph design and should not glow": the glyph arrow (src/fx/glyphs.ts),
  // painted ochre on a card, lit like paint, no emission and no halo.
  const arrow = (() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: glyphArrow(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }));
    m.rotation.x = -Math.PI / 2 + 0.75;
    m.material.userData.noPaint = true;
    const g = new THREE.Group(); g.add(m);
    world.scene.add(g); g.visible = false; return g;
  })();

  // ---- run state ----
  const run = {
    t: 0, hp: 100, lastHurt: -99, mag: MAG, reserve: RESERVE, reloadT: -1, fireCd: 0, sinceShot: 99, kills: 0, thread: 0, bound: 0,
    hold: 0, binding: null as Stretch | null, bindT: 0, mending: null as Wound | null, mendT: 0, meleeT: -1, meleeHit: false,
    spawnCd: 8, firstKill: false, firstCut: false, firstEnemy: false, untouched: 0, deadT: 0, won: false, said: new Set<string>(), knotT: -1,
    feed: [] as Array<{ text: string; t: number }>, dmgNums: [] as Array<{ el: HTMLElement; t: number; p: THREE.Vector3 }>, hitMarkT: 0, shake: 0, beatPrev: 0,
  };
  let aimK = 0, bloom = 0, lastPrompts = "", lastFeed = "";
  // Griot speaks from her script (src/game/griot.ts): each id once a run; lines queue so a reply follows the line it
  // answers; a soft radio tone carries each line until her voice files exist (BRIEF §9). Times run on the game clock.
  const sayQ: Array<{ who: string; text: string; fake: boolean; id: string }> = [];
  let sayT = 0, quietT = 0, idleN = 0;
  const say = (id: string, line = "", who = "Griot", fake = false) => {
    if (run.said.has(id)) return; run.said.add(id);
    const L = lineOf(id);
    sayQ.push({ who: L?.who ?? who, text: L?.text ?? line, fake, id: L?.id ?? id });
  };
  // Every line is voiced now (owner, 16 Dec): the file ./assets/vo/<id>.m4a, its length holding the subtitle; the
  // radio tone only when a file is missing.
  const sayTick = (dt: number) => {
    if (sayT > 0) { sayT -= dt; quietT = 0; if (sayT <= 0) hud.subtitle(null); return; }
    const n = sayQ.shift();
    if (!n) {
      // Quiet for 50 s of play: she speaks to him.
      quietT += dt;
      if (quietT > 50 && idleN < 6) { quietT = 0; idleN++; say(`idle${idleN}`); }
      return;
    }
    const v = audio.voice(n.id);
    sayT = v > 0 ? v + 0.45 : Math.max(3, 1.4 + n.text.length * 0.062);
    if (settings.subtitles) hud.subtitle(n.who, n.text, n.fake);
    if (v <= 0) { if (n.who === "Griot") audio.radio(sayT * 0.9); else audio.radio(0.25); }
  };
  const feed = (text: string) => { run.feed.unshift({ text, t: 0 }); run.feed = run.feed.slice(0, 4); };
  const toast = (title: string, sub = "") => { hud.toast(title, sub); setTimeout(() => hud.toast(null), 2600); };
  const unlock = (id: string) => { if (!profile.achievements.includes(id)) { profile.achievements.push(id); saveProfile(profile); toast("Achievement", id.replace(/-/g, " ")); } };

  let families: Families | null = null;
  // ---- Phase 2: houses, knots, guards, obelisks, Threat Sense, top-down (src/game/depth.ts) ----
  stage = "The guards wake";
  const depth = await createDepth({
    renderer, scene: world.scene, camera, nav, line: () => line, eleni, hud, audio, input, settings, pos, player, ctl,
    grade: world.post.grade as unknown as { uniforms: Record<string, THREE.IUniform> }, atmos: world.post.atmos as unknown as { mat: THREE.ShaderMaterial }, run,
    say, toast, feed, unlock,
    sealed: (h) => { if (families?.appear(h)) say("family"); },
    heal: (n) => { if (run.hp <= 0) return; run.hp = Math.min(100, run.hp + n); hud.setHealth(run.hp, 0); },
    shake: (k) => { run.shake = Math.max(run.shake, k); },
    onKill: (e, by) => onKill(e, false, by),
  });

  // The families (src/game/families.ts): out of the door when their house is sealed; the whole village at the end.
  stage = "The families";
  families = await createFamilies(renderer, world.scene, H);
  // Chapter II's captive mothers (src/game/mothers.ts): bound at camps toward three obelisks, at the village edge.
  const mothers = await createMothers(renderer, world.scene, H);
  const acacia = new THREE.Vector3(layout.acacia[0], 0, layout.acacia[1]);
  const camps = [0, 2, 4].map((i) => {
    const [ox, oz] = layout.obelisks[i]; const d = Math.hypot(ox, oz);
    const v = new THREE.Vector3((ox / d) * 108, 0, (oz / d) * 108);
    for (let k = 0; k < 12 && !nav.open(v.x, v.z, 1.2); k++) v.multiplyScalar(0.96);
    return v;
  });
  let campHot = [false, false, false];
  let wakeT = -1; // the village waking after the Final Knot (seconds), -1 before
  // Echoes (src/game/echoes.ts): his ghost where he last fell, to reclaim (his Thread and rounds) or to fight.
  const echoFig = await createEchoFigure(renderer, world.scene, H);
  let echo: EchoSave | null = null, echoState: "none" | "waiting" | "reclaimed" | "turned" = "none", echoHold = 0;

  // The village sky: the Dark Evil Cloud over a wounded village, clearing to slightly daytime as it grows strong (owner,
  // 15 Dec), with the cloud's red surges and strikes (src/game/skystate.ts). Its clock is the frame's dt (tests step it).
  const skyState = createSkyState(world, {
    lightning: (a, b, c, life, width) => depth.fx.lightning(a, b, c, life, width),
    thunder: (d, k) => audio.cloudThunder(d, k),
    ground: H,
  });
  let skyT = 0, skyPin: number | null = null;

  // The opening film in Ajire's hut (src/game/film.ts), placed and compiled now; it plays on New Run, skippable after
  // the first view. Tests skip it (?autoplay) unless they ask for it (?film); ?nofilm skips it anywhere.
  stage = "The hut";
  const film = await createFilm({
    renderer, world, camera, player, H, light: flashLight,
    radio: (d) => audio.radio(d), subtitles: () => settings.subtitles,
    keys: { skip: () => input.down("jump"), read: () => input.hit("interact") },
    cue: (id, o = {}) => audio.cue(id, { ...o, fallback: o.fallback ?? (() => audio.synth(id)) }),
    voice: (id) => audio.voice(id), voiceLen: (id) => audio.voiceLen(id),
  });
  film?.prewarm();
  let uiPeak = 0;
  const theme = installTheme(); // the one UI look over every screen, panel and prompt (src/game/theme.ts)
  const FILM_SEEN = "lootline.filmSeen";
  let freeCam: { p: THREE.Vector3; t: THREE.Vector3 } | null = null; // test shots only (__game.freeCam)

  const newRun = () => {
    eleni.clear(); hitArc.clear();
    // Daily Seed (src/game/seed.ts): today's village; any other mode, the layout's. Ranks repainted to match.
    depth.plan(null);
    if (screens.mode === "daily") depth.plan(dailyPlan(depth.houses.list, dayKey()));
    for (const h of depth.houses.list) world.village?.setRank(h.id, h.type === "elder" ? 1 : h.type === "priest" ? 2 : 0);
    depth.reset();
    line.dispose();
    line = createLinePlay(world.scene, H, world.village?.doors ?? [], colliders);
    Object.assign(run, { t: 0, hp: 100, lastHurt: -99, mag: MAG, reserve: RESERVE, reloadT: -1, fireCd: 0, sinceShot: 99, kills: 0, thread: 0, bound: 0, hold: 0, binding: null, bindT: 0,
      mending: null, mendT: 0, meleeT: -1, spawnCd: 8, firstKill: false, firstCut: false, firstEnemy: false, untouched: 0, deadT: 0, won: false, said: new Set(), knotT: -1, feed: [], hitMarkT: 0, shake: 0 });
    for (const d of run.dmgNums) d.el.remove(); run.dmgNums = [];
    sayQ.length = 0; sayT = 0; quietT = 0; idleN = 0; hud.subtitle(null);
    echo = loadEcho(); echoState = echo ? "waiting" : "none"; echoHold = 0; echoFig.place(echo, (echo?.at ?? 0) % 6.28);
    families?.reset(); mothers.reset(); chapters.stop(); campHot = [false, false, false]; wakeT = -1; Object.assign(endless, { on: false, wave: 0, left: 0, breakT: 0 });
    pos.copy(spawn); nearAt.set(1e9, 0); faceSpawn(); ctl.stamina = 4.5; ctl.free = true;
    player.reset();
    overlay.setHealth(1);
    uiPeak = 0;
    hud.setHealth(100, 0);
  };

  // ---- settings ----
  const applySettings = (s: Settings) => {
    const q = s.quality === "low" ? 0.75 : s.quality === "medium" ? 1 : Math.min(1.5, devicePixelRatio || 1);
    renderer.setPixelRatio(q * s.resScale);
    // Detail bands per tier (BRIEF §12: ≤ 300k triangles on High, ≤ 150k on Low).
    LOD.scale = s.quality === "low" ? 0.27 : s.quality === "medium" ? 0.6 : 1; // Low 0.27: the top-down view sat at the 150k cap
    LOD.minLevel = s.quality === "low" ? 1 : 0; // Low never draws a model's finest level (hut1's is 34k triangles)
    player.setDetail(s.quality === "high" ? 0 : s.quality === "medium" ? 1 : 2);
    console.info(`quality ${s.quality}: pixel ratio ${(q * s.resScale).toFixed(2)}, detail bands ×${LOD.scale}`);
    world.setSize(innerWidth, innerHeight);
    if (typeof syncPx === "function") syncPx();
    lens.setHfov(s.hfov); lens.settings.edgeWarp = s.edgeWarp;
    input.setBinds(s.binds);
    audio.setVolumes({ music: s.music, sfx: s.sfx, voice: s.voice });
    line.setColourblind(s.colourblind);
    overlay.setFlashLimit(s.flashLimit ? 0.35 : 1);
    hud.setMeleeKey(keyName(s.binds.melee));
    player.setDagger(s.dagger);
    tintGun(s.gun);
  };
  const gunMats = new Map<THREE.MeshStandardMaterial, { c: THREE.Color; r: number; m: number }>();
  player.pistol.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial) gunMats.set(m, { c: m.color.clone(), r: m.roughness, m: m.metalness }); });
  const tintGun = (f: Settings["gun"]) => {
    for (const [m, b] of gunMats) {
      m.color.copy(b.c); m.roughness = b.r; m.metalness = b.m;
      if (f === "bronze") { m.color.multiply(new THREE.Color("#e0a85a")); m.metalness = 0.85; m.roughness = 0.38; }
      if (f === "obsidian") { m.color.multiplyScalar(0.25); m.roughness = 0.18; m.metalness = 0.5; }
    }
  };
  applySettings(settings);

  // ---- flow ----
  const play = () => {
    state = "play"; screens.menu(false); screens.pause(false); hud.show(true); input.clear(); input.lock();
    audio.music("explore");
    tip("move");
  };
  // ---- chapters (docs/specs/chapters.md) ----
  /** Lay out the village as the chapters before this one left it: houses sealed, stretches bound, mothers bound. */
  const setupChapter = (id: ChapterId) => {
    const c = CHAPTERS[id - 1];
    chapters.start(id);
    const hs = depth.houses.list.filter((h) => h.state !== "sealed").sort((a, b) => a.spot.distanceTo(spawn) - b.spot.distanceTo(spawn));
    for (const h of hs.slice(0, c.presealed)) depth.houses.tie(h, 0);
    const sts = line.stretches.slice(0, c.prebound);
    for (const st of sts) line.bind(st);
    for (let i = 0; i < 4 && sts.length; i++) run.bound += line.update(0.5, 0, pos).landed.length;
    if (c.mothers) mothers.place(camps);
  };
  /** Into play: the chapter's briefing first (Enter begins), then play. */
  const enterPlay = async () => {
    const c = chapters.chapter;
    if (c && screens.mode === "reclaim" && (!p.has("autoplay") || p.has("tips"))) {
      state = "brief"; hud.show(false); input.unlock(); arrow.visible = false;
      await chapters.brief(c.id, K);
    }
    play();
    if (c?.mothers) tip("mother");
  };
  /** A tip card: play stops until the player goes on ([↓] or Enter). Once each, ever. */
  const tip = (id: string) => {
    if (state !== "play" || tips.seen(id) || tips.open || (p.has("autoplay") && !p.has("tips"))) return;
    state = "tip"; input.clear();
    void tips.show(id, K).then(() => { if (state === "tip") { state = "play"; input.clear(); input.lock(); } });
  };
  /** Tips tied to a chapter step's start. */
  const stepTip = () => {
    const n = chapters.chapter?.steps[chapters.step]?.name;
    if (n === "First Knot") tip("knot"); else if (n === "A Guard") tip("guard"); else if (n === "Hold the Line") tip("threat");
  };
  const chapterWon = async () => {
    const c = chapters.chapter!; const dr = depth.results();
    state = "results"; input.unlock(); hud.show(false); arrow.visible = false; chapters.show(false);
    const xp = run.kills * 10 + run.bound * 25 + dr.souls * 5 + dr.sealed * 20 + 250 * c.id;
    profile.runs++; profile.kills += run.kills; profile.restored += run.bound; profile.xp += xp; profile.wins++;
    saveProfile(profile); unlock(`chapter-${c.id}`);
    audio.music("victory");
    const fmtT = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    const pick = await chapters.won(run.t, dr.souls, [["Time", fmtT(run.t)], ["Houses sealed", `${dr.sealed} / ${dr.houses}`], ["Souls safe", `${dr.souls} / ${dr.soulsTotal}`], ["Eleni destroyed", `${run.kills}`], ["XP gained", `+${xp}`]]);
    if (pick === "menu") { toMenu(); return; }
    screens.setChapter(pick === "next" ? Math.min(3, c.id + 1) : c.id);
    begin();
  };
  const pause = () => { if (state !== "play") return; state = "paused"; screens.pause(true); input.unlock(); };
  const toMenu = () => { state = "menu"; screens.pause(false); screens.hideResults(); hud.show(false); input.unlock(); arrow.visible = false; newRun(); screens.menu(true); audio.music("menu"); audio.ambience(null); };
  const finish = (win: boolean, reason: string) => {
    state = "results"; input.unlock(); hud.show(false); arrow.visible = false; chapters.show(false); tips.hide();
    // He fell: his Echo stays here for the next run (BRIEF §8).
    const fell = !win && !run.won;
    if (fell) saveEcho({ x: +pos.x.toFixed(2), z: +pos.z.toFixed(2), thread: Math.floor(run.thread), rounds: Math.min(72, run.reserve + run.mag), at: Date.now() });
    const dr = depth.results();
    const xp = run.kills * 10 + run.bound * 25 + dr.souls * 5 + dr.sealed * 20 + (win ? 500 : 0);
    profile.runs++; profile.kills += run.kills; profile.restored += run.bound; profile.xp += xp;
    if (win) { profile.wins++; if (!profile.bestTime || run.t < profile.bestTime) profile.bestTime = run.t; unlock("keeper"); }
    if (profile.kills >= 100) unlock("hundred");
    saveProfile(profile);
    audio.music(win ? "victory" : "defeat");
    const r: RunResult = { win: win || run.won, time: run.t, kills: run.kills, stretches: run.bound, total: line.stretches.length, integrity: line.integrity(), xp, thread: run.thread, reason, ...dr, waves: endless.on ? Math.max(0, endless.wave - 1) : undefined,
      echo: fell ? "Left where you fell" : echoState === "reclaimed" ? "Reclaimed" : echoState === "turned" ? "Turned against you" : echoState === "waiting" ? "Still waiting" : "—" };
    screens.results(r);
    // Daily Seed: today's board (OpenGame). Never waited on: the results are up already.
    if (screens.mode === "daily") {
      const key = dayKey();
      void (async () => {
        if (r.win) await submitDaily(key, dr.souls, run.t, run.kills);
        screens.dailyBoard(key, await topDaily(key));
      })();
    }
  };
  const begin = () => {
    newRun();
    if (screens.mode === "reclaim") setupChapter(screens.chapter as ChapterId);
    // The opening film plays every time Chapter I starts (owner, 16 Dec); Skip ends it.
    if (film && (screens.mode !== "reclaim" || screens.chapter === 1) && !p.has("nofilm") && (!p.has("autoplay") || p.has("film"))) {
      state = "film"; screens.menu(false); screens.pause(false); hud.show(false); input.clear(); arrow.visible = false;
      let seen = false; try { seen = localStorage.getItem(FILM_SEEN) === "1"; } catch { /* private mode */ }
      // The film is cut to its lines' real lengths: wait (up to 8 s) until every line is decoded, so voice and
      // picture stay in step (owner, 16 Dec: "sync the audio with the video").
      const fa = film.assets(), t0 = performance.now();
      const go = () => { if (state !== "film") return; if (audio.ready(fa) || performance.now() - t0 > 8000) film.start(seen); else setTimeout(go, 100); };
      void audio.preload(fa); go();
      audio.music(null); audio.ambience("hut"); // no music in the hut (owner, 16 Dec): the fire and the night
    } else void enterPlay();
  };
  screens.on("start", begin);
  screens.on("resume", play);
  screens.on("restart", () => { screens.pause(false); begin(); });
  screens.on("again", () => { screens.hideResults(); begin(); });
  screens.on("quit", toMenu);
  addEventListener("keydown", (e) => {
    if (e.code === "Escape" && !input.locked()) { if (state === "play") pause(); else if (state === "paused") play(); }
  });
  renderer.domElement.addEventListener("click", () => { if (state === "play" && !input.locked()) input.lock(); });

  // ---- combat helpers ----
  const camFwd = new THREE.Vector3(), camRight = new THREE.Vector3();
  const rayGround = (o: THREE.Vector3, d: THREE.Vector3, max: number) => {
    let prev = 0;
    for (let t = 0.5; t <= max; t += 0.5) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < H(x, z)) { // refine
        let a = prev, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m < H(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return b;
      }
      for (const c of near) if (Math.hypot(x - c.x, z - c.z) < c.r * 0.92 && y < H(c.x, c.z) + 5) return t;
      prev = t;
    }
    return -1;
  };
  const project = (v: THREE.Vector3) => { const q = v.clone().project(camera); return { x: (q.x * 0.5 + 0.5) * innerWidth, y: (-q.y * 0.5 + 0.5) * innerHeight, on: q.z < 1 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1 }; };
  // Owner, 16 Dec: "lock onto the enemy automatically when shooting". The nearest Eleni inside a cone round the
  // crosshair (wider from the hip) with a clear line: shots go to its chest and the view is drawn onto it.
  const lockP = new THREE.Vector3();
  const lockOn = (o: THREE.Vector3, f: THREE.Vector3): THREE.Vector3 | null => {
    const cone = Math.cos(THREE.MathUtils.degToRad(14 - 8 * aimK));
    let best = -1, bestE: (typeof eleni.list)[number] | null = null;
    for (const e of eleni.list) {
      if (e.state === "dead" || e.state === "rise") continue;
      const c = lockP.set(e.pos.x, e.pos.y + 1.2 * e.fig.root.scale.x, e.pos.z);
      const dist = c.distanceTo(o); if (dist > 70) continue;
      const dot = c.clone().sub(o).divideScalar(dist).dot(f); if (dot < cone) continue;
      const score = dot * 2 - dist / 70; if (score <= best) continue;
      const dir = c.clone().sub(o).divideScalar(dist), tg = rayGround(o, dir, dist);
      if (tg > 0 && tg < dist - 0.5) continue;
      best = score; bestE = e;
    }
    if (!bestE) return null;
    return lockP.set(bestE.pos.x, bestE.pos.y + 1.2 * bestE.fig.root.scale.x, bestE.pos.z).clone();
  };
  const fire = () => {
    run.mag--; run.fireCd = 1 / RATE; run.sinceShot = 0;
    player.recoil(); audio.shot();
    run.shake = Math.max(run.shake, 0.16);
    ctl.pitch -= RECOIL * (0.55 - 0.3 * aimK); ctl.yaw += (Math.random() - 0.5) * RECOIL * 0.35;
    camera.getWorldDirection(camFwd);
    const lock = lockOn(camera.position, camFwd);
    if (lock) camFwd.copy(lock).sub(camera.position).normalize();
    bloom = Math.min(BLOOM * 8, bloom + BLOOM);
    const spread = HIP * (1 - aimK) + ADS * aimK + (pose.speed > 0.5 ? MOVE_SPREAD * (1 - aimK * 0.6) : 0) + bloom;
    const dir = camFwd.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
    const o = camera.position.clone();
    const hitE = eleni.raycast(o, dir, 160);
    const tg = rayGround(o, dir, 160);
    const muzzle = player.muzzle(new THREE.Vector3());
    let end: THREE.Vector3;
    if (hitE && (tg < 0 || hitE.t < tg)) {
      end = hitE.p;
      const pw = depth.power();
      const dmg = Math.round((hitE.head ? DMG * HEAD_K * depth.mods.head : DMG) * pw.damage);
      const died = eleni.damage(hitE.e, dmg, dir.clone().setY(0).normalize());
      audio.hitEnemy(hitE.head);
      spark(end, "#b46bff", hitE.head ? 9 : 5, 0.14);
      run.hitMarkT = 0.12; hud.hitMarker(true);
      const sp = project(end);
      if (sp.on) { const el = hud.damageNumber(sp.x, sp.y, dmg); run.dmgNums.push({ el, t: 0, p: end.clone() }); el.style.color = hitE.head ? "#ffd84a" : ""; }
      if (died) onKill(hitE.e, false);
    } else {
      end = tg > 0 ? o.clone().addScaledVector(dir, tg) : o.clone().addScaledVector(dir, 160);
      if (tg > 0) spark(end, "#d9b88a", 4, 0.1);
    }
    const tr = tracers[tracerI++ % tracers.length];
    tr.m.position.copy(muzzle); tr.m.lookAt(end); tr.m.scale.set(1, 1, muzzle.distanceTo(end)); tr.m.visible = true; tr.t = 0;
    muzzleSprite.position.copy(muzzle); muzzleSprite.visible = true; flashLight.position.copy(muzzle); flashLight.intensity = 30;
    setTimeout(() => { muzzleSprite.visible = false; flashLight.intensity = 0; }, 55);
    if (run.mag === 0) startReload();
  };
  const startReload = () => {
    if (run.reloadT >= 0 || run.reserve <= 0 || run.mag >= MAG) return;
    run.reloadT = 0; player.act("reload"); audio.reload();
  };
  const onKill = (e: Eleni, blade: boolean, by: GuardKind | "line" | null = null) => {
    if (e.credited) return;
    e.credited = true;
    run.kills++; audio.enemyDeath();
    const name = NAMES[e.kind];
    feed(by === "line" ? `✦ ${name} burned by the Line` : by ? `◆ ${GUARDS[by].name} ended a ${name}` : `${blade ? "🗡" : "✦"} ${name} destroyed`);
    if (!run.firstKill) { run.firstKill = true; unlock("first-blood"); say("kill1", "Good. Watch the Thread: it runs along a lit rope to your feet."); }
    if (blade) unlock("blade");
    if (e.kind === "whisperer") unlock("silence");
    // A little ammo back from each fallen Eleni.
    run.reserve = Math.min(RESERVE, run.reserve + 15);
  };
  let lastCry = -9;
  const hitArc = createHitArc(camera);
  const hurt = (dmg: number, from: THREE.Vector3, cry = false) => {
    if (state !== "play") return;
    // His voice: always on an orb (owner, 15 Dec), on other heavy blows too; never more than one cry in 0.7 s.
    if ((cry || dmg >= 15) && run.t - lastCry > 0.7) { lastCry = run.t; audio.hurtVoice(); }
    dmg *= depth.starving ? 1.25 : 1;
    run.hp = Math.max(0, run.hp - dmg); run.lastHurt = run.t; run.untouched = 0;
    // Where the hit came from, on screen.
    const d = from.clone().sub(camera.position); d.y = 0; d.normalize();
    camera.getWorldDirection(camFwd); camFwd.y = 0; camFwd.normalize();
    camRight.set(-camFwd.z, 0, camFwd.x);
    overlay.takeDamage(dmg / 100, { x: d.dot(camRight), y: d.dot(camFwd) * 0.6 });
    hitArc.add(from, dmg / 100);
    audio.hurt(THREE.MathUtils.clamp(d.dot(camRight), -1, 1));
    run.shake = Math.max(run.shake, 0.6);
    hud.setHealth(run.hp, 0);
    if (run.mending) { run.mending = null; line.cancelMend(); player.act("none"); ctl.free = true; }
    if (run.hp < 35) say("low", "Breathe, Ajire. Get a wall between you and them.");
    if (run.hp <= 0) { state = "dying"; run.deadT = 0; player.act("dead"); ctl.free = false; input.unlock(); }
  };

  // ---- director: who rises, and when ----
  // Endless (BRIEF §8, unlocked by a first win): after the village wakes, the Eleni keep coming in rising waves.
  const endless = { on: false, wave: 0, left: 0, breakT: 0 };
  const WAVE_KINDS: Kind[][] = [["hunter"], ["hunter", "severer"], ["hunter", "severer", "whisperer"], ["hunter", "severer", "whisperer", "elite"], ["hunter", "severer", "whisperer", "elite", "thief"]];
  const waves = (dt: number, alive: number) => {
    if (endless.left > 0) {
      if (run.spawnCd > 0 || alive >= 14 || !eleni.canSpawn()) return;
      const ks = WAVE_KINDS[Math.min(WAVE_KINDS.length - 1, endless.wave - 1)];
      camera.getWorldDirection(camFwd);
      void eleni.spawn(ks[Math.floor(Math.random() * ks.length)], pos, camFwd).then((e) => { if (e) audio.spawn(); });
      endless.left--; run.spawnCd = Math.max(0.35, 1.1 - endless.wave * 0.08);
      return;
    }
    if (alive > 0) { endless.breakT = 6; return; }
    endless.breakT -= dt;
    if (endless.breakT > 0) return;
    endless.wave++; endless.left = 4 + endless.wave * 2;
    toast(`Wave ${endless.wave}`, `${endless.left} Eleni rise · hold the village`);
    audio.alarm();
  };
  const director = (dt: number) => {
    run.spawnCd -= dt;
    const alive = eleni.alive();
    if (run.won && endless.on) { waves(dt, alive); return; }
    const cap = Math.min(12, 2 + Math.floor(run.t / 40));
    if (run.spawnCd > 0 || alive >= cap || !eleni.canSpawn() || run.won) return; // none once the village wakes
    let kind: Kind = "hunter";
    if (run.t > 24 && !run.firstCut && !eleni.list.some((e) => e.kind === "severer")) kind = "severer";
    else { const r = Math.random(); kind = r < 0.5 ? "hunter" : r < 0.78 || run.t < 80 ? "severer" : "whisperer"; if (run.t < 20) kind = "hunter"; }
    camera.getWorldDirection(camFwd);
    void eleni.spawn(kind, pos, camFwd).then((e) => { if (e) { audio.spawn(); if (!run.firstEnemy) { run.firstEnemy = true; say("enemy1", "Eleni. Uninvited, as always. Shoot first, Ajire. Ask the ancestors later."); } } });
    run.spawnCd = Math.max(3.2, 9 - run.t / 50) * (0.7 + Math.random() * 0.6);
  };

  // ---- camera ----
  const want = new THREE.Vector3();
  let camDist = 2.5;
  const mendCam = new THREE.Vector3(), mendLook = new THREE.Vector3();
  let mendBlend = 0;
  const placeCamera = (dt: number) => {
    const v = ctl.view();
    let d = v.dist;
    for (let s = 0.4; s <= v.dist; s += 0.2) {
      want.copy(v.target).addScaledVector(v.look, -s);
      if (near.some((c) => Math.hypot(want.x - c.x, want.z - c.z) < c.r + 0.25 && want.y < H(c.x, c.z) + 7)) { d = Math.max(0.6, s - 0.3); break; }
    }
    camDist += (d - camDist) * Math.min(1, dt * (d < camDist ? 20 : 4));
    if (v.dist === 0) camDist = 0;
    want.copy(v.target).addScaledVector(v.look, -camDist);
    want.y = Math.max(want.y, H(want.x, want.z) + 0.3, inRiver(want.x, want.z) ? water + 0.3 : -1e9); // the water only clamps over the river
    // Mending: the camera swings low and close beside his hands, so the knot is seen being tied (owner, 14 Dec).
    const mendingNow = !!run.mending || player.action === "drag";
    mendBlend += ((mendingNow ? 1 : 0) - mendBlend) * Math.min(1, dt * 3.5);
    const look = want.clone().add(v.look);
    if (mendBlend > 0.001) {
      const focus = run.mending ? line.point(run.mending.s) : run.binding ? line.point((run.binding.s0 + run.binding.s1) / 2) : pos;
      const side = new THREE.Vector3(Math.cos(ctl.facing), 0, -Math.sin(ctl.facing));
      mendCam.copy(pos).addScaledVector(side, -1.9).add(new THREE.Vector3(Math.sin(ctl.facing), 0, Math.cos(ctl.facing)).multiplyScalar(1.2)).setY(pos.y + 1.15);
      mendLook.copy(focus).lerp(pos, 0.45).setY(pos.y + 0.45);
      want.lerp(mendCam, mendBlend); look.lerp(mendLook, mendBlend);
    }
    if (run.shake > 0 && !settings.reducedMotion) want.add(new THREE.Vector3((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05, 0).multiplyScalar(run.shake));
    // The sprint (owner, 16 Dec: "epic, like popular games"): the camera dips on every footfall and leans into the
    // stride, a puff of dust kicks up behind each step, and the lens widens (lens.setSprint).
    sprintK += ((pose.sprint && pose.speed > 3 && !pose.air ? 1 : 0) - sprintK) * Math.min(1, dt * 5);
    if (sprintK > 0.01) {
      const was = Math.floor(runPh); runPh += dt * pose.speed * 0.43;
      if (Math.floor(runPh) !== was && sprintK > 0.5) {
        const side = (Math.floor(runPh) % 2 ? 1 : -1) * 0.14, fw = new THREE.Vector3(Math.sin(ctl.facing), 0, Math.cos(ctl.facing));
        const at = pos.clone().addScaledVector(fw, -0.25).add(new THREE.Vector3(fw.z * side, 0.08, -fw.x * side));
        spark(at, "#3c3024", 4, 0.22);
      }
      if (!settings.reducedMotion) {
        const ph = (runPh % 1) * Math.PI;
        want.y -= Math.pow(Math.sin(ph), 4) * 0.055 * sprintK;
        look.y -= Math.pow(Math.sin(ph), 4) * 0.03 * sprintK;
      }
    }
    camera.position.copy(want);
    camera.lookAt(look);
    if (sprintK > 0.01 && !settings.reducedMotion) camera.rotateZ(Math.sin((runPh % 2) * Math.PI) * 0.012 * sprintK);
    player.root.visible = !ctl.firstPerson;
  };
  let sprintK = 0, runPh = 0;

  // ---- the command wheel (Phase 4) ----
  const STILL = { move: () => ({ x: 0, y: 0 }), down: () => false, hit: () => false };
  const wheelItems = (): WheelItem[] => [
    { id: "guards", icon: "♜", label: "Guards", sub: "See the five guards, what each does and what it costs. At a tied knot, set one.", key: K("summon") },
    { id: "threat", icon: "◎", label: "Threat Sense", sub: "Red lanes on the ground: where the Eleni will go next.", key: K("threat") },
    { id: "overview", icon: "⌖", label: "Overview", sub: "Rise above the village for six seconds: every knot, cut and Eleni.", key: K("topdown") },
    { id: "griot", icon: "❧", label: "Ask Griot", sub: "What to do now, in her words." },
    { id: "manual", icon: "▤", label: "Field Manual", sub: "Every rule, key and guard, and the tip cards again." },
    { id: "lessons", icon: "✧", label: "Lessons", sub: "The Mother's Lessons you carry this run." },
  ];
  const doWheel = (it: WheelItem | null) => {
    if (!it) return;
    audio.ui();
    if (it.id === "guards") depth.browseGuards();
    else if (it.id === "threat") { input.set(settings.binds.threat, true); releaseKey = settings.binds.threat; }
    else if (it.id === "overview") overviewT = 6;
    else if (it.id === "griot") {
      const n = chapters.now();
      const o = line.objective(pos);
      const text = n ? `${n.goal}. ${n.hint.replace(/\[|\]/g, "")}` : o.kind === "stretch" ? "Find the tangled Line by its gold scar. Hold E to drag it home." : o.kind === "wound" ? "The Line is cut. Stand by the dark break and press R to mend it." : "The Line runs whole. Carry it to the Deep Well.";
      say(`wheel-griot-${wheelSaid++}`, text);
    } else if (it.id === "manual" || it.id === "lessons") { pause(); screens.manual(it.id === "lessons" ? "lessons" : "play"); }
  };
  // The guard carousel's turntable: the shown guard, alive, drawn into the card's frame after the frame itself.
  const pv = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(28, 1, 0.1, 40), kind: null as GuardKind | null, body: null as { root: THREE.Object3D; mixer: THREE.AnimationMixer } | null, spin: 0.6 };
  {
    // Its own backdrop: the panel is open there, so the clear colour (inside the scissor) is the card's background.
    pv.scene.background = new THREE.Color("#140d09");
    pv.scene.add(new THREE.HemisphereLight("#fff0dc", "#3a2a20", 1.5));
    const key = new THREE.DirectionalLight("#ffe2b8", 2.6); key.position.set(2.5, 4, 3); pv.scene.add(key);
    const rim = new THREE.DirectionalLight("#9ab8ff", 1.4); rim.position.set(-3, 2.5, -3); pv.scene.add(rim);
    pv.cam.position.set(0, 1.15, 5.2); pv.cam.lookAt(0, 1.0, 0);
  }
  const vsz = new THREE.Vector2();
  let pvErr = "";
  const drawPreview = (dt: number) => {
    const k = depth.carouselKind, r = k ? hud.carouselView() : null;
    if (!k || !r || r.width < 8) return;
    if (pv.kind !== k) {
      pv.kind = k; if (pv.body) pv.scene.remove(pv.body.root); pv.body = null;
      void depth.guards.preview(k).then((b) => { if (pv.kind === k) { pv.body = b; pv.scene.add(b.root); } }).catch((e) => { pvErr = String(e); console.warn("guard preview", e); });
    }
    if (!pv.body) return;
    pv.spin += dt * 0.45; pv.body.root.rotation.y = pv.spin; pv.body.mixer.update(dt);
    pv.cam.aspect = r.width / r.height; pv.cam.updateProjectionMatrix();
    renderer.getSize(vsz);
    const ac = renderer.autoClear;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(true); renderer.setScissor(r.left, vsz.y - r.bottom, r.width, r.height); renderer.setViewport(r.left, vsz.y - r.bottom, r.width, r.height);
    renderer.autoClear = true; renderer.render(pv.scene, pv.cam); // clears (colour and depth) only inside the scissor
    renderer.autoClear = ac; renderer.setScissorTest(false); renderer.setViewport(0, 0, vsz.x, vsz.y);
  };

  // ---- the play frame ----
  let pose = ctl.update({ move: () => ({ x: 0, y: 0 }), down: () => false, hit: () => false }, 0);
  const update = (dt: number) => {
    run.t += dt; run.sinceShot += dt; run.fireCd -= dt; run.shake = Math.max(0, run.shake - dt * 3);
    const { dx, dy } = input.takeLook();
    const sens = SENS * settings.sens * (1 - aimK * 0.35);
    // The command wheel: held [Tab] opens it (time at a quarter), the mouse leans toward a wedge, release does it.
    if (releaseKey) { input.set(releaseKey, false); releaseKey = null; }
    if (!wheel.open && input.down("wheel") && !depth.cardsOpen && !tips.open) { wheel.show(wheelItems()); audio.ui(); }
    else if (wheel.open && !input.down("wheel")) doWheel(wheel.close());
    if (wheel.open) wheel.look(dx, dy);
    else ctl.aim(dx, dy * (settings.invertY ? -1 : 1), sens);
    overviewT = Math.max(0, overviewT - dt);
    refreshNear();
    let busy = player.action === "repair" || player.action === "drag" || player.action === "knot" || player.action === "dead";
    const aiming = input.down("aim") && !busy && player.action !== "melee";
    aimK += ((aiming ? 1 : 0) - aimK) * Math.min(1, dt * 14);
    ctl.combat = (aiming || run.sinceShot < 1.5 || run.reloadT >= 0) && !busy;
    ctl.ads = aimK;
    ctl.free = !busy;
    ctl.speedK = (player.action === "melee" ? 0.5 : 1) * depth.power().speed * (aiming ? GUN_SPEED : 1);
    bloom = Math.max(0, bloom - dt * BLOOM * 14);
    // While the wheel or a guard card is open, the movement keys browse it instead of walking.
    pose = ctl.update(wheel.open || depth.cardsOpen ? STILL : input, dt);
    if (pose.roll >= 0 && pose.roll < 0.1 && player.action !== "roll") { player.act("roll"); audio.swish(); }

    // Shoot / reload / melee.
    if (input.down("shoot") && !busy && !wheel.open && !depth.cardsOpen && player.action !== "melee" && player.action !== "roll" && run.reloadT < 0 && run.fireCd <= 0 && state === "play") {
      if (run.mag > 0) fire(); else { audio.dry(); run.fireCd = 0.3; startReload(); }
    }
    if (input.down("shoot") && state === "play" && !busy && !wheel.open && !depth.cardsOpen) {
      camera.getWorldDirection(camFwd);
      const lk = lockOn(camera.position, camFwd);
      if (lk) {
        const dd = lk.sub(camera.position).normalize();
        const wantYaw = Math.atan2(-dd.x, -dd.z), wantPitch = -Math.asin(THREE.MathUtils.clamp(dd.y, -1, 1));
        const k = Math.min(1, dt * 9);
        ctl.yaw += Math.atan2(Math.sin(wantYaw - ctl.yaw), Math.cos(wantYaw - ctl.yaw)) * k;
        ctl.pitch += (THREE.MathUtils.clamp(wantPitch, -MOVE.pitchMax, MOVE.pitchMax) - ctl.pitch) * k * 0.6;
      }
    }
    if (run.reloadT >= 0) { run.reloadT += dt; if (run.reloadT > RELOAD_S * depth.mods.reload) { const n = Math.min(MAG - run.mag, run.reserve); run.mag += n; run.reserve -= n; run.reloadT = -1; } }
    if (input.hit("melee") && !busy && player.action !== "melee") { player.act("melee"); run.meleeT = 0; run.meleeHit = false; audio.swish(); }
    if (run.meleeT >= 0) {
      run.meleeT += dt;
      if (!run.meleeHit && run.meleeT > 0.28) {
        run.meleeHit = true;
        const f = new THREE.Vector3(Math.sin(ctl.facing), 0, Math.cos(ctl.facing));
        for (const e of eleni.list) {
          if (e.state === "dead" || e.state === "rise") continue;
          const to = e.pos.clone().sub(pos); to.y = 0; const d = to.length();
          if (d < 2.5 && to.normalize().dot(f) > 0.35) {
            const died = eleni.damage(e, Math.round(75 * depth.power().damage), f); audio.hitEnemy(false); spark(e.pos.clone().setY(e.pos.y + 1.1), "#ffcf7a", 7, 0.13);
            run.hitMarkT = 0.12; hud.hitMarker(true);
            if (died) onKill(e, true);
          }
        }
      }
      if (run.meleeT > 0.7) run.meleeT = -1;
    }

    // Phase 2: knots, guards, Sabotage, Threat Sense, pickers (they may take [E] or start a knot).
    const dres = depth.update(dt, busy, state === "play");
    busy = player.action === "repair" || player.action === "drag" || player.action === "knot" || player.action === "dead";
    // The Line: bind (hold E), mend (R), Final Knot (E at the Well).
    const prompts: Array<[string, string, boolean?]> = [...dres.prompts];
    const st = !busy ? line.stretchNear(pos) : null;
    const wound = !busy ? line.woundNear(pos) : null;
    const [wx, wz] = layout.deepWell;
    const atWell = Math.hypot(pos.x - wx, pos.z - wz) < 6;
    const kInteract = keyName(settings.binds.interact), kRepair = keyName(settings.binds.repair);
    if (st) {
      prompts.push([kInteract, "Drag Line", true]);
      if (input.down("interact") && !dres.usedE) {
        run.hold += dt;
        if (run.hold > 0.45) { run.hold = 0; run.binding = st; line.bind(st); player.act("drag"); audio.bind(); ctl.facing = Math.atan2(st.shifted[0].x - pos.x, st.shifted[0].z - pos.z); }
      } else run.hold = Math.max(0, run.hold - dt * 2);
    } else run.hold = 0;
    if (wound) {
      prompts.push([kRepair, wound.kind === "cut" ? "Repair Line" : "Mend scorch"]);
      if (input.hit("repair")) { run.mending = wound; run.mendT = 0; player.act("repair"); const q = line.point(wound.s); ctl.facing = Math.atan2(q.x - pos.x, q.z - pos.z); }
    } else if (input.hit("reload")) startReload();
    if (atWell && line.allBound() && line.wounds.length === 0 && !busy) {
      const gate = depth.canFinal();
      if (run.won) { /* the village is waking */ } else if (gate.ok) { prompts.push([kInteract, "Tie the Final Knot"]); if (input.hit("interact") && !dres.usedE) { player.act("knot"); run.knotT = 0; audio.knot(); } }
      else prompts.push(["…", gate.why]);
    }
    // The Echo: hold E beside it to take back what he carried; left four minutes, it turns.
    if (echoState === "waiting" && echo) {
      if (!st && !wound && !busy && Math.hypot(pos.x - echo.x, pos.z - echo.z) < 2.4) {
        prompts.push([kInteract, "Reclaim your Echo", true]);
        echoHold = input.down("interact") && !dres.usedE ? echoHold + dt : 0;
        if (echoHold > 0.6) {
          run.thread += echo.thread; run.reserve += echo.rounds; audio.pickup();
          toast("Echo reclaimed", `+${echo.thread} Thread · +${echo.rounds} rounds`);
          echoState = "reclaimed"; echoFig.place(null); saveEcho(null);
        }
      } else echoHold = 0;
      if (echoState === "waiting" && run.t > ECHO_TURNS) {
        const at = new THREE.Vector3(echo.x, H(echo.x, echo.z), echo.z);
        void eleni.spawn("elite", pos, camFwd, { at }).then((e) => { if (e) { e.hp *= 3; e.max *= 3; e.fig.root.scale.multiplyScalar(1.12); audio.alarm(); } });
        toast("Your Echo has turned", "Too long alone: it rises with your old loadout");
        echoState = "turned"; echoFig.place(null); saveEcho(null);
      }
    }
    echoFig.update(run.t);
    if (run.knotT >= 0) {
      run.knotT += dt;
      if (run.knotT > 1.6) {
        // The village wakes (BRIEF §4.7): the Line pulses gold, heartbeats in every house, the cloud clears, the families
        // come out to their chores; Griot and Ajire speak; then the results.
        run.knotT = -1; run.won = true; wakeT = 0;
        eleni.clear();
        families?.wake(depth.houses.list.filter((h) => h.state === "sealed"), pos);
        say("wake"); say("wake-reply");
        toast("The village wakes", `${depth.results().souls} souls come home`);
        for (let i = 0; i < 6; i++) setTimeout(() => audio.heartbeat(1 - i * 0.12), i * 700);
      }
    }
    if (wakeT >= 0) {
      wakeT += dt;
      line.rope.uniforms.uPulse.value = 7;
      if (wakeT > 11) {
        wakeT = -1;
        if (screens.mode === "endless") { Object.assign(endless, { on: true, wave: 0, left: 0, breakT: 4 }); toast("Endless", "The Eleni keep coming. Hold the village."); }
        else if (chapters.chapter) { void chapterWon(); return; }
        else { finish(true, "The Line runs whole from your hut through the Acacia to the Deep Well. The village is awake."); return; }
      }
    }
    families?.update(dt);
    if (run.mending) {
      run.mendT += dt;
      if (Math.floor(run.mendT * 6) !== Math.floor((run.mendT - dt) * 6)) audio.mendTick();
      const mendDur = 2.2 * depth.mods.repair;
      line.mend(run.mending, Math.min(1, run.mendT / mendDur));
      if (run.mendT >= mendDur) { run.mending = null; player.act("none"); audio.bind(); toast("Line mended"); unlock("mender"); }
    }
    const pk = JSON.stringify(prompts);
    if (pk !== lastPrompts) { lastPrompts = pk; hud.prompts(prompts, (k) => { const a = k === kRepair ? settings.binds.repair : settings.binds.interact; input.set(a, true); setTimeout(() => input.set(a, false), 600); }); }

    // Enemies.
    if (state === "play") director(dt);
    const vulnerable = !(pose.roll > 0.1 && pose.roll < 0.75) && state === "play";
    const ev = eleni.update(dt, run.t, pos, vulnerable, camera.position);
    for (const h of ev.hits) hurt(h.dmg, h.from, h.kind === "whisperer");
    if (ev.hits.some((h) => h.kind === "whisperer")) line.rope.uniforms.uPulse.value = 4.5; // the rope's pulse quickens (was 9: too fast)
    for (const s of ev.cuts) {
      line.cut(s); audio.cut(); toast("The Line is cut", `${kRepair}: repair it`);
      if (!run.firstCut) { run.firstCut = true; say("cut1", `They cut it! Kneel by the cut and press ${kRepair}. Your mother's knot still lives in your hands.`); }
    }
    for (const e of ev.deaths) { line.drop(e.pos, 1 + depth.mods.thread); if (!e.credited) onKill(e, false, "line"); }
    depth.souls(ev.stolen, ev.escaped, ev.returned);
    for (const b of ev.burns) spark(b, "#ffb347", 2, 0.08);
    const lostWhy = depth.lost();
    if (lostWhy && state === "play") { finish(false, lostWhy); return; }
    if (ev.cast) audio.orbCharge();
    line.rope.uniforms.uPulse.value += (2.2 - (line.rope.uniforms.uPulse.value as number)) * Math.min(1, dt * 0.5);

    // Line events.
    const le = line.update(dt, run.t, pos);
    if (le.thread) { run.thread += le.thread; audio.pickup(); }
    for (const s of le.landed) {
      run.bound++; run.binding = null; player.act("none"); run.untouched++;
      toast("Stretch bound", `${run.bound} / ${line.stretches.length}`);
      unlock("binder");
      if (run.untouched >= 5) unlock("untouched");
      if (run.bound === 1) { say("bind1"); say("bind1-reply"); }
      void s;
    }
    if (line.allBound() && line.wounds.length === 0) say("allbound", "The Line runs whole. Go to the Deep Well and tie the Final Knot.");
    // Griot's places and the sky (src/game/griot.ts): each once a run, on the game clock.
    // Chapter II: the captive mothers (cut free with [E], led to the Acacia); Eleni rise at a camp when he nears it.
    if (chapters.chapter?.mothers) {
      const mn = mothers.near(pos);
      const atCaptive = !!mn && (mn.state === "captive" || mn.state === "cutting");
      if (atCaptive && !st && !busy) prompts.push([kInteract, "Cut her black ropes (hold)", true]);
      const evs = mothers.update(dt, run.t, pos, atCaptive && input.down("interact") && !busy,
        (q) => eleni.list.some((e) => e.state !== "dead" && Math.hypot(e.pos.x - q.x, e.pos.z - q.z) < 9), acacia);
      for (const e of evs) {
        if (e === "freed") { toast("She is free", "Lead her to the Acacia"); audio.bind(); say(`mother-free-${mothers.free}`, "Stay close to her, Ajire. The Eleni will want her back."); }
        if (e === "home") { toast("A mother is home", "One of Valin's lessons is yours for good"); depth.grantLesson(); audio.heartbeat(1); say(`mother-home-${mothers.home}`, "She is home. Your mother taught her that lesson, long ago. Now it is yours."); }
      }
      camps.forEach((c, i) => {
        if (campHot[i] || Math.hypot(c.x - pos.x, c.z - pos.z) > 45) return;
        campHot[i] = true;
        (["hunter", "whisperer", "hunter"] as Kind[]).forEach((k, j) => void eleni.spawn(k, pos, camFwd, { at: new THREE.Vector3(c.x + Math.cos(j * 2.1) * 6, 0, c.z + Math.sin(j * 2.1) * 6) }));
      });
    }
    // The chapter's steps: objective card and hint line; a step done may open its tip; a chapter won ends the run.
    if (chapters.active) {
      const lo = line.objective(pos), dr = depth.results(), mn = mothers.near(pos);
      const ev = chapters.update(dt, run.t, {
        sealed: dr.sealed, houses: dr.houses, bound: run.bound, stretches: line.stretches.length, guardsSet: Math.max(dr.guards, depth.guards.list.filter((g) => g.state !== "dead").length), kills: run.kills,
        lineDist: Math.hypot(lo.p.x - pos.x, lo.p.z - pos.z), mothersHome: mothers.home, mothersFree: mothers.free,
        motherNear: mn ? (mn.state === "cutting" ? "captive" : mn.state as "captive" | "following" | "hiding") : null, won: run.won, key: K,
      });
      if (ev === "step") { audio.ui(); stepTip(); }
      if (ev === "clear" && chapters.chapter!.id !== 3) { void chapterWon(); return; }
    }
    // Tips the first time a thing matters.
    if (run.bound === 0 && line.stretchNear(pos)) tip("line");
    if (run.thread > 0) tip("thread");
    if (run.t > 70) tip("wheel");
    if (eleni.list.some((e) => e.state !== "dead" && e.pos.distanceTo(pos) < 26)) tip("shoot");
    if (run.firstCut) tip("repair");
    if (run.t > 1.5) say("start");
    if (run.t > 4) {
      if (Math.hypot(pos.x, pos.z) < 14) say("acacia");
      if (Math.hypot(pos.x - layout.deepWell[0], pos.z - layout.deepWell[1]) < 18) say("well-first");
      if (!run.said.has("elder-first")) for (const h of depth.houses.list) if (h.type === "elder" && Math.hypot(pos.x - h.spot.x, pos.z - h.spot.z) < 20) { say("elder-first"); break; }
      if (depth.strength() > 0.5) say("sky-clears");
    }

    // Health: regenerates after 5 s without a hit.
    if (run.t - run.lastHurt > depth.mods.regenDelay && run.hp < 100 && run.hp > 0 && !depth.starving) { run.hp = Math.min(100, run.hp + dt * 9 * depth.mods.regen); hud.setHealth(run.hp, 0); }
    overlay.setHealth(run.hp / 100);
    audio.setMuffle(THREE.MathUtils.smoothstep(1 - run.hp / 100, 0.6, 0.98));
    if (run.hp < 35 && overlay.beat < run.beatPrev) audio.heartbeat(1 - run.hp / 35);
    run.beatPrev = overlay.beat;

    // Ajire.
    player.root.position.copy(pos);
    player.root.rotation.y = ctl.facing;
    updateCrow(dt, run.t);
    hitArc.update(dt);
    player.update(dt, { speed: pose.speed, stance: pose.stance, air: pose.air, slide: pose.slide, sprint: pose.sprint, moveAngle: pose.moveAngle, aim: Math.max(aimK, run.sinceShot < 1.5 || run.reloadT >= 0 ? 1 : 0.0), pitch: ctl.viewPitch });
    lens.setAim(aiming); lens.setSprint(pose.sprint);
    lens.update(dt);
    placeCamera(dt);
    if (depth.camera(dt, (input.down("topdown") || overviewT > 0) && state === "play")) player.root.visible = true;
    // Music: the explore playlist throughout play (owner, Phase 4: the heavy-drum battle track is suspended).
    audio.music("explore");
    audio.ambience("outside");
  };

  const hudFrame = (dt: number) => {
    hud.setStamina(ctl.stamina / 4.5);
    depth.hud();
    hud.setAmmo(run.mag, run.reserve, run.reloadT >= 0 ? "Reloading…" : "Machine gun");
    const heading = -ctl.viewYaw;
    // The compass is gone (owner, 15 Dec: "Remove the navigation section totally"); the gold arrow and the map guide.
    hud.minimap(pos.x, pos.z, heading, depth.minimapColours());
    // Enemy bars (damaged or close).
    const bars: Array<{ x: number; y: number; hp: number }> = [];
    for (const e of eleni.list) {
      if (e.state === "dead" || e.state === "rise" || e.pos.distanceTo(pos) > 45) continue;
      if (e.hp >= e.max && e.pos.distanceTo(pos) > 18) continue;
      const sp = project(e.pos.clone().setY(e.pos.y + 2.05 * e.fig.root.scale.x));
      if (sp.on) bars.push({ x: sp.x, y: sp.y, hp: e.hp / e.max });
    }
    hud.enemies(bars);
    if (run.hitMarkT > 0) { run.hitMarkT -= dt; if (run.hitMarkT <= 0) hud.hitMarker(false); }
    for (let i = run.dmgNums.length - 1; i >= 0; i--) {
      const d = run.dmgNums[i]; d.t += dt;
      const sp = project(d.p.clone().setY(d.p.y + d.t * 0.8));
      d.el.style.left = `${sp.x}px`; d.el.style.top = `${sp.y}px`; d.el.style.opacity = `${Math.max(0, 1 - d.t * 1.3)}`;
      if (d.t > 0.8) { d.el.remove(); run.dmgNums.splice(i, 1); }
    }
    for (const f of run.feed) f.t += dt;
    run.feed = run.feed.filter((f) => f.t < 5);
    const fk = run.feed.map((f) => f.text).join("|");
    if (fk !== lastFeed) { lastFeed = fk; hud.feed(run.feed.map((f) => f.text)); }
    hud.update();
    // Nav arrow: ahead of him on the camera's side, pointing at the next objective; hidden when close, aiming or mending.
    // The arrow follows the chapter's step: the Line, a house, or a mother (and the Acacia while he leads her).
    const stepName = chapters.active ? chapters.chapter!.steps[chapters.step]?.name ?? "" : "";
    const mObj = chapters.chapter?.mothers && chapters.step < 3 ? mothers.objective(pos, acacia) : null;
    const lineFirst = stepName === "Waking Ground" || stepName === "The Shifted Line" || stepName === "To the Deep Well";
    const obj: { p: THREE.Vector3; kind: string } = mObj ? { p: mObj, kind: "mother" } : lineFirst ? line.objective(pos) : depth.objective(pos) ?? line.objective(pos);
    const dObj = Math.hypot(obj.p.x - pos.x, obj.p.z - pos.z);
    camera.getWorldDirection(camFwd); camFwd.y = 0; camFwd.normalize(); camRight.set(-camFwd.z, 0, camFwd.x);
    arrow.visible = dObj > 5 && aimK < 0.3 && !ctl.firstPerson && !run.mending && !run.binding && state === "play" && depth.topK < 0.05;
    if (arrow.visible) {
      const ap = pos.clone().addScaledVector(camFwd, 2.4).addScaledVector(camRight, -0.7);
      ap.y = H(ap.x, ap.z) + 1.3 + Math.sin(run.t * 4) * 0.04;
      arrow.position.copy(ap);
      arrow.rotation.y = Math.atan2(-(obj.p.x - ap.x), -(obj.p.z - ap.z));
    }
  };

  const fx = (dt: number) => {
    for (const tr of tracers) if (tr.m.visible) { tr.t += dt; (tr.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - tr.t / 0.07); if (tr.t > 0.07) tr.m.visible = false; }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.t += dt; s.v.y -= dt * 9; s.s.position.addScaledVector(s.v, dt);
      (s.s.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - s.t / 0.35);
      if (s.t > 0.35) { world.scene.remove(s.s); sparkFree.push(s.s); sparks.splice(i, 1); }
    }
  };

  // Menu: Ajire stands at his door on show; the camera frames him on the right third.
  const menuSpot = new THREE.Vector3(spawn.x + toTree.x * 14, 0, spawn.z + toTree.y * 14);
  menuSpot.y = H(menuSpot.x, menuSpot.z);
  const menuFrame = (t: number, dt: number) => {
    pos.copy(menuSpot); player.root.position.copy(pos);
    const face = Math.atan2(-toTree.x, -toTree.y) + 0.35; // back toward the hut, the Acacia behind him
    player.root.rotation.y = face;
    player.update(dt, { speed: 0, stance: 0, air: false, slide: -1, sprint: false, moveAngle: 0, aim: 0, pitch: 0 });
    const f = new THREE.Vector3(Math.sin(face), 0, Math.cos(face)), r = new THREE.Vector3(Math.cos(face), 0, -Math.sin(face));
    // The camera's screen-right is his right (r): shift the camera and its target to his left so he stands right of centre.
    const cp = pos.clone().addScaledVector(f, 3.6).addScaledVector(r, -1.25 - Math.sin(t * 0.15) * 0.08);
    cp.y = pos.y + 1.45;
    camera.position.copy(cp);
    camera.lookAt(pos.clone().addScaledVector(r, -1.2).setY(pos.y + 1.15));
    if (Math.abs(camera.fov - 42) > 0.01) { camera.fov = 42; camera.updateProjectionMatrix(); }
    line.update(dt, t, pos);
  };

  addEventListener("resize", () => { world.setSize(innerWidth, innerHeight); overlay.setAspect(innerWidth / innerHeight); syncPx(); });
  overlay.setAspect(innerWidth / innerHeight); syncPx();
  renderer.info.autoReset = false;
  let last = performance.now(), fps = 60, prevFrame = last;
  const t0 = last;
  const fpsEl = p.has("fps") ? (() => { const f = document.createElement("div"); f.style.cssText = "position:fixed;right:14px;bottom:10px;color:#f1e6d2;font:600 13px ui-monospace,Menlo,monospace;text-shadow:0 1px 3px #000;z-index:50"; document.body.appendChild(f); return f; })() : null;
  const frame = (dtIn?: number) => {
    const now = performance.now();
    const dt = dtIn ?? Math.min(0.05, (now - last) / 1000);
    last = now;
    fps += (1000 / Math.max(now - prevFrame, 1) - fps) * 0.05; // real frame rate (dt itself is clamped)
    prevFrame = now;
    const t = (now - t0) / 1000;
    if (state === "play") { update(dt * depth.timeScale * (wheel.open ? 0.25 : 1)); hudFrame(dt); sayTick(dt); }
    else if (state === "film" && film) {
      if (film.update(dt) === "cut") {
        try { localStorage.setItem(FILM_SEEN, "1"); } catch { /* private mode */ }
        film.end();
        world.setVillageSky(depth.strength(), skyT, true); // the village's own light and grade back
        pos.copy(spawn); faceSpawn(); player.root.position.copy(pos); player.root.rotation.y = ctl.facing;
        void enterPlay();
      }
    }
    else if (state === "dying") {
      run.deadT += dt;
      player.update(dt, { speed: 0, stance: 0, air: false, slide: -1, sprint: false, moveAngle: 0, aim: 0, pitch: 0 });
      eleni.update(dt, run.t, pos, false);
      overlay.setHealth(0.02);
      placeCamera(dt);
      if (run.deadT > 3) finish(false, "The Eleni brought Ajire down. His Line waits for the next Keeper's hand.");
    } else if (state === "menu" || state === "boot") menuFrame(t, dt);
    fx(dt);
    overlay.update(dt, t);
    if (fpsEl) fpsEl.textContent = `${fps.toFixed(0)} fps · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris`;
    if (freeCam) { camera.position.copy(freeCam.p); camera.lookAt(freeCam.t); camera.updateMatrixWorld(); }
    skyT += dt;
    if (state !== "film") skyState.update(dt, skyT, skyPin ?? (wakeT >= 0 ? 1 : depth.strength()), camera); // the film lights its own room
    // The UI turns crimson in the evil state: Ajire near death, or the village being lost (its strength falling well
    // below the best it reached this run). Gold the rest of the time, even while the village still sleeps.
    if (state === "play") { const st = depth.strength(); uiPeak = Math.max(uiPeak, st); }
    theme.evil(state === "play" || state === "paused" || state === "dying" ? (run.hp < 35 || uiPeak - depth.strength() > 0.15 ? 0 : 1) : 1);
    world.update(t);
    renderer.info.reset();
    world.render(t);
    if (state === "play") drawPreview(dt);
  };
  const capture = p.has("step"); // tests step frames by hand (window.__game.frame)
  // Crash-proof loop (Phase 4, owner: "sometimes it just crashes and stop playing"): three asks the browser for the
  // next frame only after this callback returns, so one thrown error used to stop the game for good. Now an error is
  // logged once (window.__errs, for the checks) and the next frame still comes.
  const errSeen = new Set<string>();
  const safeFrame = () => {
    try { frame(); } catch (e) {
      const k = String((e as Error)?.stack ?? e).slice(0, 500);
      if (!errSeen.has(k)) { errSeen.add(k); console.error("[frame]", e); (window as unknown as { __errs: string[] }).__errs = [...errSeen]; }
    }
  };
  if (!capture) renderer.setAnimationLoop(safeFrame);
  // A lost GPU context (driver reset, memory pressure): three restores it; pause play meanwhile so no fight runs blind.
  renderer.domElement.addEventListener("webglcontextlost", () => { console.warn("WebGL context lost"); pause(); });
  renderer.domElement.addEventListener("webglcontextrestored", () => console.warn("WebGL context restored"));

  // ---- warm-up (Phase 4 speed pass): every shader program the game can need is compiled behind the loading screen,
  // and one frame is drawn with one of each guard and Eleni in view (shadow programs, textures and buffers upload
  // then). Before this, the first shot, the first of each guard or Eleni, Threat Sense, the top view and the waking
  // each froze play for 0.5–1.8 s while a program compiled. ----
  {
    stage = "Warming up"; screens.progress(0.97, "Warming up…");
    const set = [...depth.guards.warmSet(), ...eleni.warmSet()];
    menuFrame(0, 0); camera.updateMatrixWorld();
    const fwd = camera.getWorldDirection(new THREE.Vector3()), side = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
    set.forEach((o, i) => {
      o.position.copy(camera.position).addScaledVector(fwd, 6 + (i % 3) * 1.5).addScaledVector(side, (i - set.length / 2) * 0.7);
      o.visible = true; world.scene.add(o);
    });
    // Compile into the same target the scene draws into (the post chain's half-float buffer): a program built for the
    // canvas has another output colour space, so it would not be the one play uses.
    const rtWas = renderer.getRenderTarget();
    renderer.setRenderTarget(world.post.composer.readBuffer);
    try { await renderer.compileAsync(world.scene, camera); } catch (e) { console.warn("warm-up compile", e); }
    renderer.setRenderTarget(rtWas);
    // Draw everything once, hidden effects too (Threat lanes, top-view marks, guard and Eleni effects, families, LOD
    // levels): Chrome on Metal builds each program's GPU pipeline on its first real draw, which stalled play just the
    // same. Behind the loading screen, then every object goes back as it was.
    world.update(0);
    const shown: THREE.Object3D[] = [], unculled: THREE.Object3D[] = [];
    world.scene.traverse((o) => {
      if (!o.visible) { o.visible = true; shown.push(o); }
      const d = o as THREE.Mesh;
      if ((d.isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) && o.frustumCulled) { o.frustumCulled = false; unculled.push(o); }
    });
    try { world.render(0); } catch (e) { console.warn("warm-up draw", e); }
    for (const o of shown) o.visible = false;
    for (const o of unculled) o.frustumCulled = true;
    for (const o of set) { world.scene.remove(o); o.visible = false; }
    world.render(0);
    // The guard carousel's turntable draws straight to the canvas (another output than the post chain's target): its
    // five bodies are built and drawn once here, in a 1-pixel scissor, so opening it never compiles anything.
    try {
      const bodies = await Promise.all(KINDS.map((k) => depth.guards.preview(k)));
      bodies.forEach((b, i) => { b.root.position.x = (i - 2) * 1.2; pv.scene.add(b.root); });
      await renderer.compileAsync(pv.scene, pv.cam);
      renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.setViewport(0, 0, 1, 1);
      renderer.render(pv.scene, pv.cam);
      renderer.setScissorTest(false); renderer.getSize(vsz); renderer.setViewport(0, 0, vsz.x, vsz.y);
      bodies.forEach((b) => { pv.scene.remove(b.root); b.root.position.set(0, 0, 0); });
    } catch (e) { console.warn("warm-up turntable", e); }
  }

  // ---- boot done: wait for the click (starts the sound), then the menu ----
  screens.progress(1, "Ready");
  stage = "Ready";
  if (!p.has("autoplay")) await screens.ready(); else { const b = document.getElementById("s-boot"); b?.classList.remove("on"); }
  audio.unlock();
  if (film) void audio.preload(film.assets()); // the film's lines and cues (missing files are skipped)
  void audio.preload(SCRIPT.filter((l) => !l.id.startsWith("film-")).map((l) => `./assets/vo/${l.id}.m4a`)); // Griot in play
  state = "menu"; screens.menu(true); audio.music("menu");
  ogReady(); // OpenGame: the first frame the player can act in
  hostControls({ pause: (pz) => { if (pz && state === "play") pause(); }, mute: (m) => audio.setMuted(m) });
  if (p.has("autoplay")) { screens.menu(false); begin(); }

  // Test hook (headless checks drive keys and read the run).
  (window as unknown as { __game: unknown }).__game = {
    /** Test hook: the guard carousel's turntable state. */
    preview: () => ({ kind: pv.kind, body: !!pv.body, car: depth.carouselKind, rect: hud.carouselView()?.toJSON() ?? null, err: pvErr }),
    input, play: () => { screens.menu(false); newRun(); play(); }, frame: (dt: number) => frame(dt),
    /** Chapters (tests): start chapter n (as from the menu); what the tracker shows. */
    chapter: (n: number) => { screens.menu(false); screens.setChapter(n); begin(); },
    lineObjective: () => { const o = line.objective(pos); return { x: o.p.x, z: o.p.z, kind: o.kind }; },
    chapterInfo: () => ({ id: chapters.chapter?.id ?? 0, step: chapters.step, name: chapters.chapter?.steps[chapters.step]?.name ?? "", active: chapters.active, state,
      card: document.getElementById("ch-card")?.textContent ?? "", hint: document.getElementById("ch-hint")?.textContent ?? "", mothersHome: mothers.home, mothersFree: mothers.free,
      mothers: mothers.list.map((m) => ({ s: m.state, x: +m.pos.x.toFixed(1), z: +m.pos.z.toFixed(1) })), camps: camps.map((c) => [+c.x.toFixed(1), +c.z.toFixed(1)]) }),
    /** Families (tests): send a house's family out; how many are shown; tie the Final Knot now (the village wakes). */
    family: (id: string) => { const h = depth.houses.get(id); return h ? !!families?.appear(h) : false; },
    familyShown: () => families?.shown ?? 0,
    wakeNow: () => { run.knotT = 1.7; },
    /** The opening film (tests): start it, run it to film time t without drawing, read its clock. */
    film: { start: () => { screens.menu(false); newRun(); state = "film"; hud.show(false); film?.start(false); }, seek: (t: number) => film?.seek(t), time: () => film?.time ?? -1, letter: () => film?.letter_t ?? -1 },
    info: () => ({
      state, x: +pos.x.toFixed(2), z: +pos.z.toFixed(2), hp: +run.hp.toFixed(1), mag: run.mag, reserve: run.reserve, kills: run.kills, thread: run.thread,
      bound: run.bound, stretches: line.stretches.length, wounds: line.wounds.length, integrity: +line.integrity().toFixed(3), enemies: eleni.alive(),
      action: player.action, hold: +run.hold.toFixed(2), fps: +fps.toFixed(0), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, lineLen: Math.round(line.length),
    }),
    teleport(x: number, z: number, f?: number) { pos.set(x, H(x, z), z); nearAt.set(1e9, 0); if (f !== undefined) { ctl.facing = f; ctl.yaw = ctl.viewYaw = f + Math.PI; } },
    look(dx: number, dy: number) { ctl.aim(dx, dy, SENS); },
    spawn: (k: Kind, x?: number, z?: number) => eleni.spawn(k, x !== undefined ? new THREE.Vector3(x, 0, z) : pos, new THREE.Vector3(0, 0, 1)),
    /** Put a new Eleni exactly at (x, z) (tests). */
    spawnAt: async (k: Kind, x: number, z: number) => { const e = await eleni.spawn(k, pos, new THREE.Vector3(0, 0, 1)); if (e) { e.pos.set(x, H(x, z), z); e.fig.root.position.copy(e.pos); } return !!e; },
    hurt: (n: number) => hurt(n, pos.clone().add(new THREE.Vector3(-3, 0, 0))),
    cut: (s: number) => line.cut(s),
    stretch: (i: number) => { const s = line.stretches[i]; return s ? { x: s.shifted[0].x, z: s.shifted[0].z, s0: s.s0 } : null; },
    point: (s: number) => line.point(s).toArray(),
    setState: (s: State) => { state = s; },
    hpSet: (n: number) => { run.hp = n; hud.setHealth(n, 0); },
    screens,
    depth: () => depth.info(),
    starve: () => depth.forceStarve(),
    cam: () => ({ p: camera.position.toArray().map((v) => +v.toFixed(2)), d: camera.getWorldDirection(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), dist: +camDist.toFixed(2), facing: +ctl.facing.toFixed(2), y: +pos.y.toFixed(2) }),
    giveThread: (n: number) => { run.thread += n; },
    /** Feet (tests: foot sliding): world positions of both feet. */
    feet: () => [player.bones.mixamorigLeftFoot, player.bones.mixamorigRightFoot].map((b) => b ? b.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)) : null),
    /** Bind every stretch at once (tests: lights every door). */
    bindAll: () => { for (const st of line.stretches) if (st.state === "shifted") line.bind(st); },
    house: (id: string) => { const h = depth.houses.get(id); return h ? { x: h.spot.x, z: h.spot.z, state: h.state, face: h.face, guard: h.guard?.kind ?? null } : null; },
    summon: (k: GuardKind, id: string) => { const h = depth.houses.get(id); if (!h) return false; const g = depth.guards.summon(k, h.id, h.spot, h.face); if (g) h.guard = g; return !!g; },
    seal: (id: string) => { const h = depth.houses.get(id); if (h) depth.houses.tie(h, run.t); },
    burst: (k: GuardKind) => { const g = depth.guards.list.find((q) => q.kind === k); if (g) depth.fx.burst(k, g.pos); },
    obelisk: (i: number) => { const o = depth.obelisks.list[i]; return o ? { x: o.pos.x, z: o.pos.z, active: o.active } : null; },
    spawnOpt: (k: Kind, x: number, z: number, house?: string, mode?: "free" | "watch" | "siege") => eleni.spawn(k, pos, new THREE.Vector3(0, 0, 1), { at: new THREE.Vector3(x, H(x, z), z), house: house ?? null, mode }),
    /** Every drawn mesh under a scene child, with its triangles (budget work). */
    meshes: (top: string) => {
      const out: Array<[string, number, number, string]> = [];
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const root = world.scene.children.find((c) => c.name === top) ?? world.scene.getObjectByName(top);
      root?.traverseVisible((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        if (m.frustumCulled && !fr.intersectsObject(m)) return;
        const g = m.geometry; const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
        const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
        if (!inst) return;
        out.push([`${o.parent?.name || o.parent?.type}/${o.name || o.type}`, inst, Math.round(n * inst), (m.material as THREE.Material).type ?? "multi"]);
      });
      return out.sort((a, b) => b[2] - a[2]);
    },
    /** Rendered triangles and calls each scene child adds (hidden in turn, one render each; budget work). */
    contrib: () => {
      const draw = () => { renderer.info.reset(); world.render(run.t); return { c: renderer.info.render.calls, t: renderer.info.render.triangles }; };
      const all = draw();
      const out: Array<[string, number, number]> = [];
      for (const ch of world.scene.children) {
        if (!ch.visible || (ch as THREE.Light).isLight) continue; // hiding a light would recompile every material
        ch.visible = false;
        const r = draw();
        ch.visible = true;
        const dt = all.t - r.t, dc = all.c - r.c;
        if (dt > 500 || dc > 0) out.push([ch.name || ch.type, dc, dt]);
      }
      draw();
      return { calls: all.c, tris: all.t, by: out.sort((a, b) => b[2] - a[2]) };
    },
    /** Pin the village sky to a strength (0 evil .. 1 clear) for tests and shots; null follows the village again. */
    sky: (s: number | null) => { skyPin = s; if (s !== null) skyState.set(s, skyT); return skyState.phase; },
    skyPhase: () => skyState.phase,
    /** A fixed camera for close-up shots (tests): from p looking at t; null gives the camera back. */
    freeCam: (p: number[] | null, t?: number[]) => { freeCam = p && t ? { p: new THREE.Vector3(...p), t: new THREE.Vector3(...t) } : null; },
    /** What each guard is doing (tests). */
    guardInfo: () => depth.guards.list.map((g) => ({ kind: g.kind, state: g.state, cur: g.cur, alert: g.alert })),
    /** A guard's bone in world space (tests: close-ups of hands). */
    guardBone: (k: GuardKind, bone: string) => { const g = depth.guards.list.find((q) => q.kind === k); if (!g) return null; let b: THREE.Object3D | undefined; g.root.traverse((o) => { if (o.name === bone) b = o; }); return b ? b.getWorldPosition(new THREE.Vector3()).toArray() : null; },
    /** Scene children by name, and showing or hiding every one with a name (look-dev work). */
    sceneChildren: () => world.scene.children.map((c) => `${c.name || c.type}${c.visible ? "" : " (hidden)"}`),
    /** Debug: show or hide one scene child by index (look checks). */
    toggleChild: (i: number) => { const c = world.scene.children[i]; if (!c) return null; c.visible = !c.visible; return `${c.name || c.type} → ${c.visible}`; },
    toggle: (name: string, on: boolean) => { for (const c of world.scene.children) if ((c.name || c.type) === name) c.visible = on; },
    /** Triangles each model would draw at its current levels, before frustum culling (budget work). */
    lodStats: () => ({ village: world.village?.stats(), dressing: world.dressing?.stats() }),
    /** Triangles each batch drew in the last main render, by model level (budget work). */
    batches: () => {
      const out: Array<[string, number, number]> = [];
      world.scene.traverse((o) => {
        const bm = o as THREE.BatchedMesh & { _multiDrawCount: number; _multiDrawCounts: Int32Array };
        if (!bm.isBatchedMesh || bm.layers.mask !== 1) return;
        let n = 0;
        for (let i = 0; i < bm._multiDrawCount; i++) n += bm._multiDrawCounts[i];
        out.push([bm.name, bm._multiDrawCount, Math.round(n / 3)]);
      });
      return out.sort((a, b) => b[2] - a[2]);
    },
    /** Shader programs alive now (speed checks: what compiled mid-play). */
    progs: () => {
      const who = new Map<number, string>();
      world.scene.traverse((o) => {
        const ms = (o as THREE.Mesh).material; if (!ms) return;
        for (const m of Array.isArray(ms) ? ms : [ms]) {
          const pr = (renderer.properties.get(m) as { currentProgram?: { id: number } }).currentProgram;
          if (pr && !who.has(pr.id)) { let a: THREE.Object3D | null = o, path = ""; for (let i = 0; a && i < 3; i++, a = a.parent) path = (a.name || a.type) + (path ? "/" + path : ""); who.set(pr.id, `${m.type}${m.name ? ":" + m.name : ""} on ${path}`); }
        }
      });
      return (renderer.info.programs ?? []).map((q) => `#${q.id} ${who.get(q.id) ?? "(not in scene: shadow/depth or post)"}`);
    },
    /** Budget probe (BRIEF §12): what the main camera draws, by owner (scene child > its child), frustum-tested. */
    budget: () => {
      camera.updateMatrixWorld();
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const by = new Map<string, { draws: number; tris: number }>();
      let draws = 0, tris = 0;
      world.scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine)) return;
        if (m.frustumCulled && !fr.intersectsObject(m)) return;
        const g = m.geometry as THREE.BufferGeometry;
        const n = g.index ? g.index.count : g.attributes.position?.count ?? 0;
        const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
        if (inst === 0) return;
        const t = (m.isMesh ? Math.min(n, g.drawRange.count) / 3 : 0) * inst;
        const d = Array.isArray(m.material) ? Math.max(1, g.groups.length) : 1;
        let a: THREE.Object3D = o, b: THREE.Object3D | null = null;
        while (a.parent && a.parent !== world.scene) { b = a; a = a.parent; }
        const key = `${a.name || a.type}${b && b !== o ? " > " + (b.name || b.type) : ""}`;
        const e = by.get(key) ?? { draws: 0, tris: 0 }; e.draws += d; e.tris += t; by.set(key, e);
        draws += d; tris += t;
      });
      return { draws, tris: Math.round(tris), calls: renderer.info.render.calls, rtris: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0,
        by: [...by.entries()].map(([k, v]) => ({ k, d: v.draws, t: Math.round(v.tris) })).sort((x, y) => y.d - x.d) };
    },
  };
}
