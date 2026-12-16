// The game world in the locked look (BRIEF §10, version 1): terrain, river, village, grass, embers, firelight, sky,
// cached sun shadows and the post chain. Shared by the look-dev views and the game.
import * as THREE from "three";
import { paintObject } from "../render/painted";
import { createPost } from "../render/post";
import { loadTerrain, type Terrain } from "./terrain";
import { createSky, LOOKS, villageLook, sunDirection, atmosOf, gradeOf, type SkyLook } from "./sky";
import { makeWaterMaterial } from "./water";
import { buildVillage, type Village } from "./village";
import { buildDressing } from "./dressing";
import { createGrass } from "./grass";
import { createMotes } from "./particles";
import { createFirelight } from "./firelight";
import { createShadowCache } from "./shadows";

/** fire: the doorway glows, off by default since 14 Dec (the owner: they sat wrong in the huts; removed). */
export interface WorldOptions { village?: boolean; grass?: boolean; motes?: boolean; fire?: boolean; post?: boolean; hires?: string; royalScale?: number; look?: number; low?: boolean }

export async function createWorld(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, o: WorldOptions = {}) {
  const scene = new THREE.Scene();
  let look: SkyLook = LOOKS[o.look ?? 0] ?? LOOKS[0];
  const sky = createSky(scene, renderer);
  const terrain: Terrain = await loadTerrain(renderer, { hires: o.hires, low: o.low });
  scene.add(terrain.group);
  const water = makeWaterMaterial({ heightTex: terrain.heightTex, mapSize: terrain.meta.size, level: terrain.meta.water });
  terrain.river.material = water;
  terrain.river.renderOrder = 2;
  const village: Village | null = o.village === false ? null : await buildVillage(renderer, terrain, { royalScale: o.royalScale });
  if (village) scene.add(village.group);
  // The owner's trees, bushes and pines (realism pass).
  const dressing = village ? await buildDressing(renderer, terrain) : null;
  if (dressing) scene.add(dressing.group);
  const grass = o.grass === false ? null : await createGrass(terrain, { renderer });
  if (grass) scene.add(grass.mesh);
  if (grass && village?.roofTufts.length) scene.add(grass.fixed(village.roofTufts));
  const motes = o.motes === false ? null : createMotes();
  if (motes) scene.add(motes.points);
  const fire = village && o.fire === true ? createFirelight(village.doors, 6, village.torches) : null;
  if (fire) scene.add(fire.group);
  // The owner's High-Contrast Painted Surfaces on every lit material of the world (src/render/painted.ts).
  paintObject(scene);

  let sd = sunDirection(look);
  const applyLook = (env = true) => {
    sky.apply(look, undefined, env);
    sd = sunDirection(look);
    water.uniforms.uSunDir.value.copy(sd);
    water.uniforms.uSunCol.value.copy(sky.uniforms.uSunCol.value);
    water.uniforms.uSky.value.copy(sky.uniforms.uMid.value);
    water.uniforms.uHorizon.value.copy(sky.uniforms.uHorizonSun.value);
    water.uniforms.uShallow.value.set(look.water.shallow);
    water.uniforms.uDeep.value.set(look.water.deep);
    water.uniforms.uFoam.value.set(look.water.foam);
    water.uniforms.uLight.value = look.water.light;
    motes?.set({ sunDir: sd, ember: look.embers });
    fire?.set({ fire: look.fire });
  };
  applyLook();

  const shadows = createShadowCache(renderer, scene, sky.sun);
  const post = createPost(renderer, scene, camera);
  let atmos = atmosOf(look);
  let haze = 1;
  const applyPost = () => {
    atmos = atmosOf(look);
    post.atmos.set({ ...atmos, density: atmos.density * haze });
    post.setGrade(gradeOf(look));
    post.setExposure(look.exposure);
    post.setTone(look.tone ?? 0);
    post.bloom.strength = look.bloom ?? 0.42;
  };
  applyPost();
  const fwd = new THREE.Vector3(), centre = new THREE.Vector3();
  let skyStep = -1, skyAt = -99, lastT = 0, churnBoost = 0;
  const base = { sun: sky.sun.intensity, hemi: sky.hemi.intensity, vig: look.grade.vignette };

  return {
    scene, terrain, village, dressing, sky, post, shadows,
    get look() { return look; },
    looks: LOOKS,
    /** Switch to look i of LOOKS (sky, sun, light, haze, grade, water, tints). */
    setLook(i: number) { look = LOOKS[((i % LOOKS.length) + LOOKS.length) % LOOKS.length]; applyLook(); applyPost(); },
    /** Use any look (for the day's progress: lerpLook(DAWN, LOOKS[0], t)). */
    useLook(l: SkyLook) { look = l; applyLook(); applyPost(); },
    /**
     * The village sky (owner, 15 Dec): s is the village's strength, 0 wounded (the Dark Evil Cloud) .. 1 strong
     * ("slightly daytime"). Applied in 1/32 steps at most every 1.2 s, since a step rebuilds the sky's light probe.
     */
    setVillageSky(sv: number, now: number, force = false) {
      const step = Math.round(THREE.MathUtils.clamp(sv, 0, 1) * 32) / 32;
      if (!force && (step === skyStep || now - skyAt < 1.2)) return;
      // The light probe only on 1/8 steps (it costs a few ms); colours, lights and haze on every 1/32 step.
      const probe = force || Math.floor(step * 8) !== Math.floor(skyStep * 8);
      skyStep = step; skyAt = now;
      look = villageLook(step); applyLook(probe); applyPost();
      base.sun = sky.sun.intensity; base.hemi = sky.hemi.intensity; base.vig = look.grade.vignette;
    },
    /**
     * The evil cloud's surge, every frame (cheap: uniforms and two light strengths, no new lights): glow 0..1 builds in
     * the cracks, flash 0..1 is the strike. The key light from the cloud and the fill brighten red with it, and the edge
     * of the screen pulses red on a flash. Scaled by how evil the sky is.
     */
    surge(glow: number, flash: number) {
      const ev = look.evil ?? 0;
      sky.uniforms.uSurge.value = glow * ev; sky.uniforms.uFlash.value = flash * ev;
      churnBoost = glow * 0.4 * ev;
      // Lightning in the cloud lights the whole village (owner, 16 Dec): each flicker floods the key and fill light.
      sky.sun.intensity = base.sun * (1 + ev * (glow * 0.35 + flash * 2.2));
      sky.hemi.intensity = base.hemi * (1 + ev * (glow * 0.25 + flash * 1.4));
      const vt = post.grade.uniforms.uVigTint.value as THREE.Color;
      vt.setRGB(0.14 * ev * (glow * 0.3 + flash), 0.02 * ev * flash, 0.02 * ev * flash);
      post.grade.uniforms.uVignette.value = base.vig - ev * flash * 0.08;
    },
    /** Haze density as a multiple of the look's (high views use less). */
    setHaze(k: number) { haze = k; post.atmos.set({ ...atmos, density: atmos.density * k }); },
    update(t: number) {
      water.uniforms.uTime.value = t;
      sky.uniforms.uTime.value = t;
      // The cloud's churn: its speed is the look's, a little faster while the power charges (surge()).
      const dtf = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
      sky.uniforms.uFlow.value += dtf * (look.churn ?? 1) * (1 + churnBoost);
      camera.updateMatrixWorld();
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      village?.update(camera, t);
      dressing?.update(camera);
      if (grass) { grass.place(camera.position.clone().addScaledVector(fwd, 40)); grass.setTime(t); }
      motes?.update(t, camera);
      fire?.update(t, camera);
      // Shadows centred 60 m ahead of the camera (on the ground), refreshed when that point snaps to a new 32 m cell.
      centre.copy(camera.position).addScaledVector(fwd, 60);
      shadows.update(centre, sd, terrain.heightAt);
    },
    render(t: number) {
      if (o.post === false) renderer.render(scene, camera); else post.render(t);
    },
    setSize(w: number, h: number) { renderer.setSize(w, h); post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); },
  };
}
export type World = Awaited<ReturnType<typeof createWorld>>;
