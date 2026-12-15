// The game world in the locked look (BRIEF §10, version 1): terrain, river, village, grass, embers, firelight, sky,
// cached sun shadows and the post chain. Shared by the look-dev views and the game.
import * as THREE from "three";
import { paintObject } from "../render/painted";
import { createPost } from "../render/post";
import { loadTerrain, type Terrain } from "./terrain";
import { createSky, LOOKS, sunDirection, atmosOf, gradeOf, type SkyLook } from "./sky";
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
  const motes = o.motes === false ? null : createMotes();
  if (motes) scene.add(motes.points);
  const fire = village && o.fire === true ? createFirelight(village.doors) : null;
  if (fire) scene.add(fire.group);
  // The owner's High-Contrast Painted Surfaces on every lit material of the world (src/render/painted.ts).
  paintObject(scene);

  let sd = sunDirection(look);
  const applyLook = () => {
    sky.apply(look);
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

  return {
    scene, terrain, village, dressing, sky, post, shadows,
    get look() { return look; },
    looks: LOOKS,
    /** Switch to look i of LOOKS (sky, sun, light, haze, grade, water, tints). */
    setLook(i: number) { look = LOOKS[((i % LOOKS.length) + LOOKS.length) % LOOKS.length]; applyLook(); applyPost(); },
    /** Use any look (for the day's progress: lerpLook(DAWN, LOOKS[0], t)). */
    useLook(l: SkyLook) { look = l; applyLook(); applyPost(); },
    /** Haze density as a multiple of the look's (high views use less). */
    setHaze(k: number) { haze = k; post.atmos.set({ ...atmos, density: atmos.density * k }); },
    update(t: number) {
      water.uniforms.uTime.value = t;
      sky.uniforms.uTime.value = t;
      camera.updateMatrixWorld();
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      village?.update(camera);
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
