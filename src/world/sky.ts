// Sky, sun, fill light, image-based light, haze and grade for the locked look (BRIEF §10): style E2 + The After
// Market's crushed blacks + the dark sunset of "The return of IFE" (low blood-orange sun in red-orange haze, dark
// silhouetted cliffs and mesas, dusty air). Target frames: docs/plan/img/style/F1–F4.jpg. Colours are sRGB hex as picked
// from the targets.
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
  water: { shallow: string; deep: string; foam: string; light: number };
  embers: number; // ember brightness
  fire: number;   // hearth glow strength (the doorway glows were removed, 14 Dec)
  // Stylized looks only (owner's "Unreal" prompt, 14 Dec): ACES tone curve, a rim light opposite the sun, bloom.
  tone?: number; rim?: number; rimColor?: string; bloom?: number;
}

/**
 * The looks (realism pass, 14 Dec). The owner found version 1 "too orangy ... everywhere is just so warm" and asked for
 * realistic shading, not a cartoon. A and B are natural light over the scans' true colours; C is version 1 as it was
 * approved (its red tints now applied at run time), kept to compare. The game starts on A; L cycles them.
 */
export const LOOKS: SkyLook[] = [
  {
    label: "A · Golden hour (natural)",
    zenith: "#1b3a72", mid: "#5d86bf", horizonSun: "#f1bd88", horizonAway: "#a9bbd2", ground: "#2a2520", skyGain: 1.05,
    cloudLit: "#fbe0bc", cloudDark: "#58617a", cloudCover: 0.38,
    sun: "#ffdcaa", sunIntensity: 4.0, elevation: 16, azimuth: 318,
    discCore: "#fff3dc", discSize: 0.9, discGain: 2.0, glowWide: 0.2, glowTight: 0.7,
    hemiSky: "#9cb6d8", hemiGround: "#6e5040", hemi: 0.55, env: 0.3, exposure: 1.1,
    atmos: { density: 0.000032, falloff: 0.006, away: "#9fb2cc", toward: "#f2cfa6", glow: 0.25, skyBlend: 0.1 },
    grade: { crush: 0.01, contrast: 1.1, saturation: 1.12, shadow: [0.9, 0.95, 1.05], high: [1.0, 0.96, 0.88], split: 0.04, vignette: 0.24, grain: 0.02 },
    groundTint: [1, 1, 1], wallTint: [1, 1, 1],
    water: { shallow: "#5c5442", deep: "#1d2828", foam: "#d6cfbf", light: 0.75 },
    embers: 0.0, fire: 0,
  },
  {
    label: "B · Late sunset (restrained)",
    zenith: "#1f2c4c", mid: "#6a6f8e", horizonSun: "#f29a5c", horizonAway: "#7d7f92", ground: "#1e1a18", skyGain: 1.0,
    cloudLit: "#f4a870", cloudDark: "#3c3a48", cloudCover: 0.42,
    sun: "#ffae70", sunIntensity: 3.0, elevation: 8.5, azimuth: 318,
    discCore: "#ffd8a4", discSize: 1.1, discGain: 2.4, glowWide: 0.22, glowTight: 0.9,
    hemiSky: "#8090b2", hemiGround: "#4e3c30", hemi: 0.62, env: 0.32, exposure: 1.0,
    atmos: { density: 0.00007, falloff: 0.006, away: "#7c8296", toward: "#e9a474", glow: 0.35, skyBlend: 0.1 },
    grade: { crush: 0.015, contrast: 1.08, saturation: 0.98, shadow: [0.86, 0.92, 1.06], high: [1.0, 0.9, 0.78], split: 0.05, vignette: 0.3, grain: 0.025 },
    groundTint: [1, 1, 1], wallTint: [1, 1, 1],
    water: { shallow: "#4e4034", deep: "#17191e", foam: "#c9b49c", light: 0.65 },
    embers: 0.35, fire: 0,
  },
  {
    label: "C · Blood sunset (version 1, to compare)",
    zenith: "#2c0c08", mid: "#922a0e", horizonSun: "#e0561a", horizonAway: "#2e1816", ground: "#120a08", skyGain: 1.0,
    cloudLit: "#e8601e", cloudDark: "#170909", cloudCover: 0.46,
    sun: "#ff7030", sunIntensity: 2.8, elevation: 7.5, azimuth: 318,
    discCore: "#ffa040", discSize: 1.35, discGain: 3.0, glowWide: 0.2, glowTight: 1.1,
    hemiSky: "#4a3634", hemiGround: "#1a100c", hemi: 0.55, env: 0.18, exposure: 1.0,
    atmos: { density: 0.00008, falloff: 0.006, away: "#1c1618", toward: "#6e2610", glow: 0.4, skyBlend: 0.1 },
    grade: { crush: 0.035, contrast: 1.14, saturation: 1.05, shadow: [0.48, 0.45, 0.48], high: [1.0, 0.7, 0.4], split: 0.06, vignette: 0.42, grain: 0.04 },
    groundTint: [0.46, 0.33, 0.36], wallTint: [0.6, 0.46, 0.44],
    water: { shallow: "#4a2416", deep: "#160a07", foam: "#7a4a30", light: 0.55 },
    embers: 1.1, fire: 0,
  },
];
/** The default look (A). */
export const LOOK: SkyLook = LOOKS[0];

/**
 * Dawn (BRIEF §3.6, §10: "dawn, a little dark"; the day brightens toward golden hour as the village gets stronger).
 * The sun low in the east, cool blue-grey light, a peach horizon, and the dusty haze of the December harmattan
 * (dry-season dust from the Sahara that pales the sky across the West African savanna). Not in the L cycle yet: shown
 * on the plan page first.
 */
export const DAWN: SkyLook = {
  label: "Dawn (game start)",
  zenith: "#1f2d4c", mid: "#5d6c8e", horizonSun: "#efb08a", horizonAway: "#7a8199", ground: "#1d1b1c", skyGain: 0.95,
  cloudLit: "#f3bea0", cloudDark: "#4d5064", cloudCover: 0.42,
  sun: "#ffc9a2", sunIntensity: 2.3, elevation: 6, azimuth: 105,
  discCore: "#fff0dc", discSize: 1.05, discGain: 1.8, glowWide: 0.3, glowTight: 0.8,
  hemiSky: "#8597bb", hemiGround: "#4a4038", hemi: 0.66, env: 0.28, exposure: 1.08,
  atmos: { density: 0.00011, falloff: 0.007, away: "#9097ab", toward: "#eebc9c", glow: 0.35, skyBlend: 0.16 },
  grade: { crush: 0.015, contrast: 1.06, saturation: 0.94, shadow: [0.86, 0.92, 1.08], high: [1.0, 0.93, 0.87], split: 0.05, vignette: 0.28, grain: 0.025 },
  groundTint: [1, 1, 1], wallTint: [1, 1, 1],
  water: { shallow: "#555450", deep: "#1a2026", foam: "#c8c6c0", light: 0.6 },
  embers: 0, fire: 0,
};

/**
 * Stylized looks (owner, 14 Dec: the "Unreal Engine 5 stylized / hand-painted AAA" prompt, "with a touch of the
 * existing graphics art"). On top of look A's sky and the scans: ACES filmic, a cool sky / warm ground fill for
 * warm-versus-cool shadows, a cool rim light opposite the sun, richer colour, softer contrast, a little more bloom and
 * depth haze. Shown on the plan page first; not in the L cycle until the owner picks one.
 */
export const STYLIZED: SkyLook[] = [
  {
    ...LOOKS[0],
    label: "S1 · Painted golden hour",
    zenith: "#1452a8", mid: "#5a9ee6", horizonSun: "#ffcf86", horizonAway: "#a6d0f2", skyGain: 1.15,
    cloudLit: "#ffe6b8", cloudDark: "#5a6e9a",
    sun: "#ffc47a", sunIntensity: 5.0,
    hemiSky: "#78b2f0", hemiGround: "#b06a38", hemi: 1.05, env: 0.7, exposure: 1.18,
    atmos: { density: 0.00005, falloff: 0.006, away: "#9cc4ec", toward: "#ffd59c", glow: 0.4, skyBlend: 0.14 },
    grade: { crush: 0.004, contrast: 1.06, saturation: 1.45, shadow: [0.74, 0.95, 1.2], high: [1.08, 0.93, 0.76], split: 0.14, vignette: 0.34, grain: 0.012 },
    groundTint: [1.06, 0.96, 0.86], wallTint: [1.05, 0.95, 0.88],
    tone: 1, rim: 2.0, rimColor: "#a8d0ff", bloom: 0.6,
  },
  {
    ...LOOKS[1],
    label: "S2 · Painted blood dusk (IFE sunset)",
    zenith: "#2a1a3a", mid: "#9a4a3a", horizonSun: "#ff8a3a", horizonAway: "#5a4660", skyGain: 1.05,
    cloudLit: "#ff9a5a", cloudDark: "#3a2a40",
    sun: "#ff9a58", sunIntensity: 3.8, elevation: 9,
    hemiSky: "#6a86b8", hemiGround: "#8a4426", hemi: 0.9, env: 0.5, exposure: 1.08,
    atmos: { density: 0.00009, falloff: 0.006, away: "#6a6688", toward: "#ff9a62", glow: 0.5, skyBlend: 0.16 },
    grade: { crush: 0.008, contrast: 1.05, saturation: 1.26, shadow: [0.74, 0.9, 1.15], high: [1.08, 0.86, 0.7], split: 0.12, vignette: 0.36, grain: 0.015 },
    groundTint: [0.92, 0.82, 0.78], wallTint: [0.95, 0.86, 0.8],
    tone: 1, rim: 1.4, rimColor: "#8fb8ff", bloom: 0.7, embers: 0.6,
  },
];

/** A look between two (t 0..1): colours blend in linear light, numbers linearly; the sun arcs up and over between them. */
export function lerpLook(a: SkyLook, b: SkyLook, t: number, arc = 34): SkyLook {
  const out: Record<string, unknown> = {};
  const mix = (x: unknown, y: unknown): unknown => {
    if (typeof x === "number" && typeof y === "number") return x + (y - x) * t;
    if (typeof x === "string" && x.startsWith("#")) return "#" + new THREE.Color(x).lerp(new THREE.Color(y as string), t).getHexString();
    if (Array.isArray(x)) return x.map((v, i) => mix(v, (y as unknown[])[i]));
    if (x && typeof x === "object") { const o: Record<string, unknown> = {}; for (const k of Object.keys(x)) o[k] = mix((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k]); return o; }
    return t < 0.5 ? x : y;
  };
  for (const k of Object.keys(a)) out[k] = mix((a as unknown as Record<string, unknown>)[k], (b as unknown as Record<string, unknown>)[k]);
  const l = out as unknown as SkyLook;
  l.elevation += Math.sin(Math.PI * t) * arc;
  l.label = t <= 0 ? a.label : t >= 1 ? b.label : `${a.label} → ${b.label} (${Math.round(t * 100)}%)`;
  return l;
}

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
  // Rim / back light opposite the sun, a little above the horizon, no shadows (off unless a look sets it).
  const rim = new THREE.DirectionalLight(0xffffff, 0);
  scene.add(rim, rim.target);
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
    rim.intensity = look.rim ?? 0;
    rim.color.copy(col(look.rimColor ?? "#9ec4ff"));
    rim.target.position.copy(focus);
    rim.position.copy(focus).add(new THREE.Vector3(-dir.x, 0, -dir.z).normalize().setY(0.45).multiplyScalar(600));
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
  return { dome, sun, hemi, rim, apply, uniforms };
}
