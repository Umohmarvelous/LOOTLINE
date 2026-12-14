// VirtualLensSystem (BRIEF §10, prompt D): the player picks a horizontal field of view (70–110°; presets Console 75,
// PC 90, Pro 110), kept as horizontal on every window shape (converted to the vertical FOV three.js uses). Aiming down
// sights zooms in with damping; sprinting kicks the FOV out by a few degrees; above 95° an optional edge warp and colour
// fringe soften the stretched corners while the centre stays sharp. Settings live in localStorage.
import * as THREE from "three";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

export const LENS_PRESETS = { console: 75, pc: 90, pro: 110 } as const;
const KEY = "lootline.lens";

export interface LensSettings { hfov: number; edgeWarp: boolean }

export function loadLens(): LensSettings {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "{}"); return { hfov: THREE.MathUtils.clamp(+s.hfov || 90, 70, 110), edgeWarp: s.edgeWarp !== false }; }
  catch { return { hfov: 90, edgeWarp: true }; }
}
export function saveLens(s: LensSettings): void { localStorage.setItem(KEY, JSON.stringify(s)); }

/** Vertical FOV (degrees) for a horizontal FOV at an aspect ratio. */
export function vfovOf(hfov: number, aspect: number): number {
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfov) / 2) / aspect));
}

const EdgeWarpShader = {
  uniforms: { tDiffuse: { value: null }, uK: { value: 0 }, uAspect: { value: 16 / 9 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uK, uAspect; varying vec2 vUv;
    void main(){
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float r2 = dot(p, p);
      // Pull the stretched edges in (centre untouched: the warp grows with r^4), and split colour slightly there.
      float w = 1.0 - uK * 0.06 * r2 * r2;
      vec2 q = p * w / vec2(uAspect, 1.0) + 0.5;
      vec2 f = (q - 0.5) * uK * 0.006 * r2;
      vec3 c = vec3(texture2D(tDiffuse, q + f).r, texture2D(tDiffuse, q).g, texture2D(tDiffuse, q - f).b);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createLens(camera: THREE.PerspectiveCamera, settings: LensSettings = loadLens()) {
  const warp = new ShaderPass(EdgeWarpShader);
  let ads = 0, adsTarget = 0, kick = 0, kickTarget = 0;
  const ADS_ZOOM = 0.62; // ADS: 62% of the base FOV
  const SPRINT_KICK = 6; // degrees
  const apply = () => {
    const h = THREE.MathUtils.clamp(settings.hfov * THREE.MathUtils.lerp(1, ADS_ZOOM, ads) + kick, 40, 120);
    camera.fov = vfovOf(h, camera.aspect);
    camera.updateProjectionMatrix();
    warp.uniforms.uK.value = settings.edgeWarp ? THREE.MathUtils.smoothstep(h, 95, 110) : 0;
    warp.uniforms.uAspect.value = camera.aspect;
    warp.enabled = warp.uniforms.uK.value > 0.001;
    return h;
  };
  return {
    settings, warp,
    /** Current horizontal FOV in degrees. */
    get hfov() { return apply(); },
    setHfov(h: number) { settings.hfov = THREE.MathUtils.clamp(h, 70, 110); saveLens(settings); apply(); },
    setAim(on: boolean) { adsTarget = on ? 1 : 0; },
    setSprint(on: boolean) { kickTarget = on ? SPRINT_KICK : 0; },
    /** For stills: jump straight to a state. */
    snap(o: { ads?: number; sprint?: boolean }) { if (o.ads !== undefined) ads = adsTarget = o.ads; if (o.sprint !== undefined) kick = kickTarget = o.sprint ? SPRINT_KICK : 0; apply(); },
    update(dt: number) {
      // Critically damped feel: ADS in about 0.18 s, sprint kick eases over about 0.35 s.
      ads += (adsTarget - ads) * (1 - Math.exp(-dt * 16));
      kick += (kickTarget - kick) * (1 - Math.exp(-dt * 8));
      return apply();
    },
  };
}
