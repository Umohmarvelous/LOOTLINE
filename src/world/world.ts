// The game world in the locked look (BRIEF §10, version 1): terrain, river, village, grass, embers, firelight, sky,
// cached sun shadows and the post chain. Shared by the look-dev views and the game.
import * as THREE from "three";
import { createPost } from "../render/post";
import { loadTerrain, type Terrain } from "./terrain";
import { createSky, LOOK, sunDirection, atmosOf, gradeOf } from "./sky";
import { makeWaterMaterial } from "./water";
import { buildVillage, type Village } from "./village";
import { createGrass } from "./grass";
import { createMotes } from "./particles";
import { createFirelight } from "./firelight";
import { createShadowCache } from "./shadows";

export interface WorldOptions { village?: boolean; grass?: boolean; motes?: boolean; fire?: boolean; post?: boolean; hires?: string; royalScale?: number }

export async function createWorld(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, o: WorldOptions = {}) {
  const scene = new THREE.Scene();
  const look = LOOK;
  const sky = createSky(scene, renderer);
  const terrain: Terrain = await loadTerrain(renderer, { hires: o.hires });
  scene.add(terrain.group);
  const water = makeWaterMaterial({ heightTex: terrain.heightTex, mapSize: terrain.meta.size, level: terrain.meta.water });
  terrain.river.material = water;
  terrain.river.renderOrder = 2;
  const village: Village | null = o.village === false ? null : await buildVillage(renderer, terrain, { royalScale: o.royalScale });
  if (village) scene.add(village.group);
  const grass = o.grass === false ? null : await createGrass(terrain);
  if (grass) scene.add(grass.mesh);
  const motes = o.motes === false ? null : createMotes();
  if (motes) scene.add(motes.points);
  const fire = village && o.fire !== false ? createFirelight(village.doors) : null;
  if (fire) scene.add(fire.group);

  sky.apply(look);
  const sd = sunDirection(look);
  water.uniforms.uSunDir.value.copy(sd);
  water.uniforms.uSunCol.value.copy(sky.uniforms.uSunCol.value);
  water.uniforms.uSky.value.copy(sky.uniforms.uMid.value);
  water.uniforms.uHorizon.value.copy(sky.uniforms.uHorizonSun.value);
  water.uniforms.uShallow.value.set("#4a2416");
  water.uniforms.uDeep.value.set("#160a07");
  water.uniforms.uFoam.value.set("#7a4a30");
  water.uniforms.uLight.value = 0.55;
  motes?.set({ sunDir: sd, ember: look.embers });
  fire?.set({ fire: look.fire });

  const shadows = createShadowCache(renderer, scene, sky.sun);
  const post = createPost(renderer, scene, camera);
  const atmos = atmosOf(look);
  post.atmos.set(atmos);
  post.setGrade(gradeOf(look));
  post.setExposure(look.exposure);
  const fwd = new THREE.Vector3(), centre = new THREE.Vector3();

  return {
    scene, terrain, village, sky, look, post, shadows,
    /** Haze density as a multiple of the look's (high views use less). */
    setHaze(k: number) { post.atmos.set({ ...atmos, density: atmos.density * k }); },
    update(t: number) {
      water.uniforms.uTime.value = t;
      sky.uniforms.uTime.value = t;
      camera.updateMatrixWorld();
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      village?.update(camera);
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
