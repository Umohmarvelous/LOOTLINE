// Sky dome, sun, hemisphere fill, haze and image-based light, with the two looks the day moves between:
// dawn (start of a run, a little dark) and golden hour (village strong).
import * as THREE from "three";

export interface SkyLook {
  zenith: string; horizon: string; haze: string; ground: string;
  sun: string; sunIntensity: number; elevation: number; azimuth: number; // degrees; azimuth from north, clockwise
  hemiSky: string; hemiGround: string; hemi: number; env: number;
  fog: string; fogDensity: number; exposure: number;
}

export const LOOKS: Record<string, SkyLook> = {
  dawn: {
    zenith: "#1f4f7e", horizon: "#e29a70", haze: "#cf9474", ground: "#5a4636",
    sun: "#ffb06a", sunIntensity: 2.3, elevation: 9, azimuth: 76,
    hemiSky: "#8b9cc0", hemiGround: "#6a4630", hemi: 0.55, env: 0.55,
    fog: "#c08f78", fogDensity: 0.0015, exposure: 1.05,
  },
  golden: {
    zenith: "#2d73a6", horizon: "#f0b883", haze: "#e6b386", ground: "#6b5440",
    sun: "#ffc27c", sunIntensity: 3.3, elevation: 15, azimuth: 252,
    hemiSky: "#a8bcd8", hemiGround: "#7a5232", hemi: 0.7, env: 0.7,
    fog: "#d8ad86", fogDensity: 0.00105, exposure: 1.12,
  },
};

const lin = (hex: string) => new THREE.Color(hex);

export function sunDirection(look: SkyLook): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(look.elevation), az = THREE.MathUtils.degToRad(look.azimuth);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const uniforms = {
    uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4500, 48, 24),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith, uHorizon, uHaze, uGround, uSunDir, uSunCol; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float y = d.y;
          vec3 mid = mix(uZenith, vec3(0.62, 0.78, 0.86), 0.55);
          float yy = clamp(y, 0.0, 1.0);
          vec3 col = mix(uHorizon, mid, smoothstep(0.0, 0.22, yy));
          col = mix(col, uZenith, smoothstep(0.18, 0.85, yy));
          col = mix(col, uGround, smoothstep(0.0, -0.12, y));
          col = mix(col, uHaze, exp(-abs(y) * 14.0) * 0.6);
          float s = max(dot(d, uSunDir), 0.0);
          col += uSunCol * (pow(s, 1400.0) * 40.0 + pow(s, 24.0) * 0.45 + pow(s, 4.0) * 0.18);
          gl_FragColor = vec4(col, 1.0);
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
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.06;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -175; sc.right = sc.top = 175; sc.near = 10; sc.far = 900;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.6);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xffffff, 0.002);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT: THREE.WebGLRenderTarget | null = null;
  const skyOnly = new THREE.Scene();

  function apply(look: SkyLook, focus = new THREE.Vector3()) {
    uniforms.uZenith.value.copy(lin(look.zenith));
    uniforms.uHorizon.value.copy(lin(look.horizon));
    uniforms.uHaze.value.copy(lin(look.haze));
    uniforms.uGround.value.copy(lin(look.ground));
    uniforms.uSunCol.value.copy(lin(look.sun)).multiplyScalar(1.4);
    const dir = sunDirection(look);
    uniforms.uSunDir.value.copy(dir);
    sun.color.copy(lin(look.sun));
    sun.intensity = look.sunIntensity;
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(dir, 450);
    hemi.color.copy(lin(look.hemiSky));
    hemi.groundColor.copy(lin(look.hemiGround));
    hemi.intensity = look.hemi;
    (scene.fog as THREE.FogExp2).color.copy(lin(look.fog));
    (scene.fog as THREE.FogExp2).density = look.fogDensity;
    renderer.toneMappingExposure = look.exposure;
    // Image-based light from the sky itself.
    const clone = dome.clone();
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
