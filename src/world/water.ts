// Muddy river water (BRIEF §10: a muddy river, not blue): depth from the terrain height texture, slow flow south,
// sky fresnel, sun glint, foam at the banks.
import * as THREE from "three";

export function makeWaterMaterial(o: { heightTex: THREE.Texture; mapSize: number; level: number }) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uHeight: { value: null }, uMap: { value: o.mapSize }, uLevel: { value: o.level }, uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
      uSky: { value: new THREE.Color(0.3, 0.45, 0.7) }, uHorizon: { value: new THREE.Color(0.9, 0.7, 0.5) },
      uShallow: { value: new THREE.Color("#6e5434") }, uDeep: { value: new THREE.Color("#2f2214") }, uFoam: { value: new THREE.Color("#b89a74") },
      uLight: { value: 1 },
    },
  ]);
  uniforms.uHeight.value = o.heightTex;
  return new THREE.ShaderMaterial({
    uniforms, fog: true, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uHeight; uniform float uMap, uLevel, uTime, uLight;
      uniform vec3 uSunDir, uSunCol, uSky, uHorizon, uShallow, uDeep, uFoam;
      varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float waves(vec2 p, float t){ return vn(p + vec2(0.0, t*0.55)) + 0.5*vn(p*2.3 + vec2(t*0.15, t*1.05)) + 0.25*vn(p*5.1 + vec2(-t*0.2, t*1.6)); }
      void main(){
        float ground = texture2D(uHeight, vW.xz / uMap + 0.5).r;
        float depth = uLevel - ground;
        if (depth < -0.02) discard;
        vec2 p = vW.xz * vec2(0.42, 0.22); float e = 0.08;
        float h0 = waves(p, uTime), hx = waves(p + vec2(e, 0.0), uTime), hz = waves(p + vec2(0.0, e), uTime);
        vec3 n = normalize(vec3((h0 - hx) * 0.55, 1.0, (h0 - hz) * 0.55));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.03 + 0.42 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 R = reflect(-V, n);
        vec3 skyc = mix(uHorizon, uSky, clamp(R.y * 1.6, 0.0, 1.0)) * 0.62;
        float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * 5.0;
        float d = clamp(depth / 1.4, 0.0, 1.0);
        vec3 body = mix(uShallow, uDeep, d) * uLight * (0.6 + 0.4 * h0 / 1.75);
        vec3 col = mix(body, skyc, fres) + uSunCol * spec;
        float foam = smoothstep(0.14, 0.0, depth) * smoothstep(0.35, 0.75, vn(vW.xz * 1.9 + vec2(0.0, uTime * 0.6)));
        col = mix(col, uFoam * uLight, foam * 0.7);
        float alpha = mix(0.6, 0.97, smoothstep(0.0, 0.8, depth));
        gl_FragColor = vec4(col, max(alpha, fres) * smoothstep(-0.02, 0.06, depth));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
