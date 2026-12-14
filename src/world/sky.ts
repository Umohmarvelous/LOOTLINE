// Sky, sun, fill light, image-based light, haze and grade for the locked look (BRIEF §10): style E2 + The After
// Market's crushed blacks + the dark sunset of "The return of IFE" (low blood-orange sun in red-orange haze, dark
// silhouetted cliffs and mesas, dusty air). Target frames: docs/plan/img/style/F1–F4.jpg. Three presets of that look
// for the owner to pick from; colours are sRGB hex as picked from the targets.
import * as THREE from "three";
import type { Atmos, Grade } from "../render/post";
import { GROUND_TINT } from "./terrain";
import { WALL_TINT } from "./paint";

export interface SkyLook {
  label: string;
  // Sky: horizon toward / away from the sun, a band above it, the zenith, and below the horizon.
  zenith: string; mid: string; horizonSun: string; horizonAway: string; ground: string; skyGain: number;
  cloudLit: string; cloudDark: string; cloudCover: number;
  // Sun: light colour and strength, position (degrees; azimuth from north, clockwise), disc core colour, disc radius
  // (degrees) and the wide / tight glow around it.
  sun: string; sunIntensity: number; elevation: number; azimuth: number;
  discCore: string; discSize: number; discGain: number; glowWide: number; glowTight: number;
  hemiSky: string; hemiGround: string; hemi: number; env: number; exposure: number;
  atmos: { density: number; falloff: number; away: string; toward: string; glow: number; skyBlend: number };
  grade: { crush: number; contrast: number; saturation: number; shadow: [number, number, number]; high: [number, number, number]; split: number; vignette: number; grain: number };
  groundTint: [number, number, number]; wallTint: [number, number, number]; // albedo multipliers (linear)
  embers: number; // ember brightness
  fire: number;   // doorway and hearth glow strength
}

export const LOOKS: Record<string, SkyLook> = {
  // F1/F2: red-orange sky behind dark maroon cloud, a deep orange sun low over the rim, flat-topped mesas in red haze.
  o1: {
    label: "Blood sunset",
    zenith: "#2c0c08", mid: "#922a0e", horizonSun: "#e0561a", horizonAway: "#2e1816", ground: "#120a08", skyGain: 1.0,
    cloudLit: "#e8601e", cloudDark: "#170909", cloudCover: 0.46,
    sun: "#ff7030", sunIntensity: 2.8, elevation: 7.5, azimuth: 318,
    discCore: "#ffa040", discSize: 1.35, discGain: 3.0, glowWide: 0.2, glowTight: 1.1,
    hemiSky: "#4a3634", hemiGround: "#1a100c", hemi: 0.55, env: 0.18, exposure: 1.0,
    atmos: { density: 0.00008, falloff: 0.006, away: "#1c1618", toward: "#6e2610", glow: 0.4, skyBlend: 0.1 },
    grade: { crush: 0.035, contrast: 1.14, saturation: 1.05, shadow: [0.48, 0.45, 0.48], high: [1.0, 0.7, 0.4], split: 0.06, vignette: 0.42, grain: 0.04 },
    groundTint: [0.46, 0.33, 0.36], wallTint: [0.6, 0.46, 0.44],
    embers: 1.1, fire: 1.0,
  },
  // F3 leaning to E2: a bigger amber-gold sun higher up, warmer light on ground and walls, lifted shadows: the most
  // readable of the three for play.
  o2: {
    label: "Amber dusk",
    zenith: "#2a0e08", mid: "#963a0e", horizonSun: "#f4861e", horizonAway: "#3c221a", ground: "#160c08", skyGain: 1.0,
    cloudLit: "#f4882a", cloudDark: "#22110c", cloudCover: 0.5,
    sun: "#ff9440", sunIntensity: 3.6, elevation: 10, azimuth: 318,
    discCore: "#ffd27a", discSize: 1.6, discGain: 3.2, glowWide: 0.18, glowTight: 1.2,
    hemiSky: "#5e4a44", hemiGround: "#22160e", hemi: 0.8, env: 0.24, exposure: 1.04,
    atmos: { density: 0.00007, falloff: 0.006, away: "#262022", toward: "#8a3e16", glow: 0.45, skyBlend: 0.1 },
    grade: { crush: 0.02, contrast: 1.08, saturation: 1.02, shadow: [0.46, 0.47, 0.5], high: [1.0, 0.78, 0.48], split: 0.06, vignette: 0.34, grain: 0.03 },
    groundTint: [0.56, 0.42, 0.4], wallTint: [0.72, 0.58, 0.52],
    embers: 0.8, fire: 0.8,
  },
  // F4: the sun sinking behind the rim, deep red haze, near-black shadows, the darkest frame and the most embers.
  o3: {
    label: "Sun on the horizon",
    zenith: "#1c0605", mid: "#7a1a08", horizonSun: "#d4400f", horizonAway: "#241010", ground: "#0e0605", skyGain: 1.0,
    cloudLit: "#d0401a", cloudDark: "#100606", cloudCover: 0.44,
    sun: "#ff5a22", sunIntensity: 2.4, elevation: 5.0, azimuth: 318,
    discCore: "#ff8a30", discSize: 1.55, discGain: 2.8, glowWide: 0.2, glowTight: 1.0,
    hemiSky: "#3e2a28", hemiGround: "#140a08", hemi: 0.45, env: 0.14, exposure: 0.96,
    atmos: { density: 0.00013, falloff: 0.005, away: "#1a1213", toward: "#6a1e0e", glow: 0.5, skyBlend: 0.14 },
    grade: { crush: 0.06, contrast: 1.2, saturation: 1.06, shadow: [0.48, 0.43, 0.47], high: [1.0, 0.62, 0.34], split: 0.07, vignette: 0.5, grain: 0.05 },
    groundTint: [0.42, 0.28, 0.31], wallTint: [0.54, 0.4, 0.38],
    embers: 1.5, fire: 1.2,
  },
};

const col = (hex: string) => new THREE.Color(hex);

export function sunDirection(look: SkyLook): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(look.elevation), az = THREE.MathUtils.degToRad(look.azimuth);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

export function atmosOf(look: SkyLook): Atmos {
  const a = look.atmos;
  return { density: a.density, heightFalloff: a.falloff, away: col(a.away), toward: col(a.toward), glow: a.glow, sunDir: sunDirection(look), skyBlend: a.skyBlend };
}
export function gradeOf(look: SkyLook): Partial<Grade> {
  const g = look.grade;
  return { crush: g.crush, contrast: g.contrast, saturation: g.saturation, shadowTint: new THREE.Color(...g.shadow), highlightTint: new THREE.Color(...g.high), split: g.split, vignette: g.vignette, grain: g.grain };
}

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const uniforms = {
    uZenith: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizonSun: { value: new THREE.Color() },
    uHorizonAway: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uSkyGain: { value: 1 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uDiscCore: { value: new THREE.Color() },
    uDiscSize: { value: 0.02 }, uDiscGain: { value: 3 }, uGlowWide: { value: 0.4 }, uGlowTight: { value: 1.2 },
    uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uCloudCover: { value: 0.5 }, uTime: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4500, 64, 32),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith, uMid, uHorizonSun, uHorizonAway, uGround, uSunDir, uSunCol, uDiscCore, uCloudLit, uCloudDark;
        uniform float uSkyGain, uDiscSize, uDiscGain, uGlowWide, uGlowTight, uCloudCover, uTime; varying vec3 vDir;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
        void main(){
          vec3 d = normalize(vDir); float y = d.y;
          float sAz = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)) * 0.5 + 0.5; // 1 toward the sun's bearing
          float yy = clamp(y, 0.0, 1.0);
          // Horizon glow toward the sun, a dark red band above it, a near-black maroon zenith.
          vec3 horizon = mix(uHorizonAway, uHorizonSun, pow(sAz, 2.6));
          vec3 midc = mix(uMid * 0.45, uMid, pow(sAz, 1.6));
          vec3 c = mix(horizon, midc, smoothstep(0.0, 0.2, yy));
          c = mix(c, uZenith, smoothstep(0.08, 0.75, yy));
          c *= uSkyGain;
          c = mix(c, uGround, smoothstep(0.0, -0.03, y));
          float s = max(dot(d, uSunDir), 0.0);
          // Broken dark cloud over the upper sky; edges and undersides catch the sun on its side.
          vec2 cp = d.xz / max(y + 0.12, 0.04);
          float a1 = fbm(cp * vec2(0.32, 0.9) + vec2(uTime * 0.004, 0.0)), a2 = fbm(cp * 1.7 + 5.1);
          float cl = a1 * 0.8 + a2 * 0.3;
          float cov = smoothstep(uCloudCover, uCloudCover + 0.16, cl) * smoothstep(0.03, 0.12, y);
          // Gaps between the clouds glow red-orange toward the sun; the masses are dark with lit rims.
          c *= 1.0 + 0.6 * pow(sAz, 3.0) * (1.0 - cov);
          float lit = clamp(pow(s, 3.0) * 1.3 + pow(sAz, 5.0) * 0.5 * (1.0 - smoothstep(0.06, 0.45, y)), 0.0, 1.0);
          float edge = 1.0 - smoothstep(uCloudCover + 0.01, uCloudCover + 0.1, cl); // thin rims catch the light
          vec3 cloud = mix(uCloudDark, uCloudLit * uSkyGain, clamp(lit * (0.06 + 0.94 * edge * edge), 0.0, 1.0));
          c = mix(c, cloud, cov * 0.97);
          // Sun: wide and tight glow, then the disc (hot core, red limb), sinking into the horizon haze.
          c += uSunCol * (pow(s, 6.0) * uGlowWide + pow(s, 80.0) * uGlowTight) * (1.0 - cov * 0.55);
          float r = acos(clamp(s, 0.0, 1.0));
          float disc = 1.0 - smoothstep(uDiscSize * 0.9, uDiscSize, r);
          vec3 discCol = mix(uSunCol, uDiscCore, smoothstep(0.0, 0.85, 1.0 - r / uDiscSize)) * uDiscGain;
          float sink = mix(0.3, 1.0, smoothstep(-0.004, 0.02, y));
          c = mix(c, discCol, disc * (1.0 - cov * 0.85) * sink);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.onBeforeRender = (_r, _s, camera) => dome.position.copy(camera.position);
  scene.add(dome);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.12;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -175; sc.right = sc.top = 175; sc.near = 10; sc.far = 1200;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.6);
  scene.add(hemi);
  scene.fog = null; // haze is a post pass (render/post.ts) so it can scatter toward the sun

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT: THREE.WebGLRenderTarget | null = null;
  const skyOnly = new THREE.Scene();

  function apply(look: SkyLook, focus = new THREE.Vector3()) {
    uniforms.uZenith.value.copy(col(look.zenith));
    uniforms.uMid.value.copy(col(look.mid));
    uniforms.uHorizonSun.value.copy(col(look.horizonSun));
    uniforms.uHorizonAway.value.copy(col(look.horizonAway));
    uniforms.uGround.value.copy(col(look.ground));
    uniforms.uSkyGain.value = look.skyGain;
    uniforms.uCloudLit.value.copy(col(look.cloudLit));
    uniforms.uCloudDark.value.copy(col(look.cloudDark));
    uniforms.uCloudCover.value = look.cloudCover;
    uniforms.uSunCol.value.copy(col(look.sun));
    uniforms.uDiscCore.value.copy(col(look.discCore));
    uniforms.uDiscSize.value = THREE.MathUtils.degToRad(look.discSize);
    uniforms.uDiscGain.value = look.discGain;
    uniforms.uGlowWide.value = look.glowWide;
    uniforms.uGlowTight.value = look.glowTight;
    const dir = sunDirection(look);
    uniforms.uSunDir.value.copy(dir);
    sun.color.copy(col(look.sun));
    sun.intensity = look.sunIntensity;
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(dir, 600);
    hemi.color.copy(col(look.hemiSky));
    hemi.groundColor.copy(col(look.hemiGround));
    hemi.intensity = look.hemi;
    renderer.toneMappingExposure = look.exposure; // read by the post chain's tone curve (render/post.ts)
    GROUND_TINT.value.setRGB(...look.groundTint);
    WALL_TINT.value.setRGB(...look.wallTint);
    // Image-based light from the sky alone, without the sun disc (it would put hot specks in every reflection).
    const clone = dome.clone();
    clone.material = (dome.material as THREE.ShaderMaterial).clone();
    (clone.material as THREE.ShaderMaterial).uniforms = { ...uniforms, uDiscGain: { value: 0 }, uGlowTight: { value: 0 } };
    clone.onBeforeRender = () => {};
    clone.position.set(0, 0, 0);
    skyOnly.clear();
    skyOnly.add(clone);
    envRT?.dispose();
    envRT = pmrem.fromScene(skyOnly, 0, 1, 9000);
    scene.environment = envRT.texture;
    scene.environmentIntensity = look.env;
  }
  return { dome, sun, hemi, apply, uniforms };
}
