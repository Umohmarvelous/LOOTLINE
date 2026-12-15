// Houses, knots and souls (BRIEF §5, Phase 2). Every house but Ajire's own hut holds 3–4 souls. A knot tied at its door
// (on the Line, [E]) seals it: its souls are safe. Royal houses (gold crown glyph) give damage and draw Majan's worst;
// Elder and Priest houses (staff glyph) speed repairs and earn earlier warnings; Common houses (clay glyph) give Thread.
// Three houses were knotted long ago by Valin: they start dim (weak but holding) and wake to full strength when the
// Line joins them to the Acacia. A knot breaks only after its guard falls; a broken knot costs double Thread to re-tie.
// Visuals are effects, not models: one instanced glyph ring at each door, one instanced light pillar, one point sprite
// per house mark (crown / staff / clay) above the door. Three draws for the whole village.
import * as THREE from "three";
import layout from "../world/layout.json";
import { glyphStrip, GLYPHS } from "../fx/glyphs";
import type { LinePlay } from "./lineplay";
import type { Guard } from "./guards";

export type HouseType = "royal" | "elder" | "priest" | "common";
export type KnotState = "open" | "dim" | "sealed" | "broken";
export interface House {
  id: string; type: HouseType; name: string; souls: number; spot: THREE.Vector3; face: number; node: number; s: number;
  state: KnotState; hp: number; max: number; guard: Guard | null; lost: boolean; taken: boolean; ties: number;
  watchT: number; hitT: number; tiedAt: number; centre: THREE.Vector3;
}

export const SOULS: Record<HouseType, number> = { royal: 4, elder: 4, priest: 4, common: 3 };
export const COST: Record<HouseType, number> = { royal: 3, elder: 2, priest: 2, common: 1 };
const KNOT_HP: Record<HouseType, number> = { royal: 360, elder: 300, priest: 300, common: 240 };
/** Valin's old knots (weak, holding). */
export const DIM_HOUSES = ["C6", "E3", "C4"];
const COL = { open: new THREE.Color("#8a8076"), dim: new THREE.Color("#b07a2a"), sealed: new THREE.Color("#ffc04a"), hurt: new THREE.Color("#ff3a24"), broken: new THREE.Color("#3a1050") };
export const STATE_CSS: Record<string, string> = { open: "#8a8076", dim: "#b07a2a", sealed: "#ffc04a", hurt: "#ff3a24", broken: "#170b1c", lost: "#5a4a6a" };

const TITLE: Record<HouseType, string> = { royal: "Royal house", elder: "Elder's house", priest: "Priest's house", common: "Common house" };

export function createHouses(scene: THREE.Scene, H: (x: number, z: number) => number, line: () => LinePlay) {
  const list: House[] = [];
  const L0 = line();
  let ci = 0, ei = 0, ri = 0;
  for (const b of layout.buildings) {
    if (b.type === "opening") continue;
    const node = layout.linePath.indexOf(b.id);
    const n = L0.nodes[node];
    const spot = new THREE.Vector3(n.x, H(n.x, n.z), n.z);
    const type = b.type as HouseType;
    const num = type === "common" ? ++ci : type === "royal" ? ++ri : type === "elder" ? ++ei : 0;
    list.push({ id: b.id, type, name: type === "priest" ? "the Priest's house" : `${TITLE[type]} ${num}`, souls: SOULS[type], spot, face: Math.atan2(n.x - b.pos[0], n.z - b.pos[1]),
      node, s: n.s, state: "open", hp: 0, max: KNOT_HP[type], guard: null, lost: false, taken: false, ties: 0, watchT: 0, hitT: -99, tiedAt: -99,
      centre: new THREE.Vector3(b.pos[0], H(b.pos[0], b.pos[1]), b.pos[1]) });
  }
  const N = list.length;
  // Each house as the layout made it (the Daily Seed changes some for a run; a plain run puts them back).
  const orig = new Map(list.map((h) => [h.id, { type: h.type, name: h.name, souls: h.souls, max: h.max }]));
  let dimIds: string[] = DIM_HOUSES;

  // ---- visuals ----
  const ringGeo = new THREE.PlaneGeometry(2.6, 2.6); ringGeo.rotateX(-Math.PI / 2);
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), aMode = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  ringGeo.setAttribute("aCol", aCol); ringGeo.setAttribute("aMode", aMode);
  const ringMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGlyphs: { value: glyphStrip() } },
    vertexShader: /* glsl */ `attribute vec3 aCol; attribute vec2 aMode; varying vec2 vUv; varying vec3 vCol; varying vec2 vMode;
      void main(){ vUv = uv; vCol = aCol; vMode = aMode; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform sampler2D uGlyphs; varying vec2 vUv; varying vec3 vCol; varying vec2 vMode;
      void main(){
        vec2 d = vUv - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
        float ang = atan(d.y, d.x) / 6.2832 + 0.5, m = vMode.x;
        float u = fract(ang + uTime * 0.02) * 12.0, v = clamp((r - 0.58) / 0.32, 0.0, 1.0);
        float gi = floor(fract(sin(floor(u) * 12.9) * 4375.5) * ${GLYPHS}.0);
        float g = texture2D(uGlyphs, vec2((gi + fract(u)) / ${GLYPHS}.0, v)).r * step(0.58, r) * step(r, 0.9);
        float edge = (1.0 - smoothstep(0.0, 0.03, abs(r - 0.55))) + (1.0 - smoothstep(0.0, 0.025, abs(r - 0.95)));
        float k = m < 0.5 ? 0.25 : m < 1.5 ? 0.6 + 0.2 * sin(uTime * 1.3) : m < 2.5 ? 1.2 : m < 3.5 ? 0.4 + 0.9 * step(0.5, fract(uTime * 5.0)) : 0.5;
        float flare = exp(-vMode.y * 2.5) * 3.0;
        gl_FragColor = vec4(vCol * (g * 1.3 + edge * 0.7 + (1.0 - r) * 0.12) * (k + flare), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, N);
  rings.frustumCulled = false; rings.renderOrder = 3;
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.5, 4.2, 14, 1, true); pillarGeo.translate(0, 2.1, 0);
  const pCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  pillarGeo.setAttribute("aCol", pCol);
  const pillarMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `attribute vec4 aCol; varying vec4 vCol; varying vec2 vUv; varying float vDist;
      void main(){ vCol = aCol; vUv = uv; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uTime; varying vec4 vCol; varying vec2 vUv; varying float vDist;
      void main(){ float e = pow(1.0 - vUv.y, 2.2) * (0.75 + 0.25 * sin(vUv.y * 18.0 - uTime * 3.0)) * smoothstep(2.0, 12.0, vDist);
        gl_FragColor = vec4(vCol.rgb * e * vCol.a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, N);
  pillars.frustumCulled = false; pillars.renderOrder = 3;
  // House marks: crown (royal), staff (elder / priest), clay pot (common), drawn once into a 3-cell atlas.
  const atlas = (() => {
    const cv = document.createElement("canvas"); cv.width = 384; cv.height = 128;
    const g = cv.getContext("2d")!; g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineWidth = 9; g.lineJoin = "round"; g.lineCap = "round";
    // crown
    g.beginPath(); g.moveTo(22, 96); g.lineTo(18, 40); g.lineTo(42, 66); g.lineTo(64, 28); g.lineTo(86, 66); g.lineTo(110, 40); g.lineTo(106, 96); g.closePath(); g.stroke();
    for (const x of [18, 64, 110]) { g.beginPath(); g.arc(x, x === 64 ? 26 : 38, 7, 0, 6.3); g.fill(); }
    // staff with a crook and two cowries
    g.beginPath(); g.moveTo(192, 112); g.lineTo(192, 34); g.arc(206, 34, 14, Math.PI, 0); g.stroke();
    for (const y of [64, 84]) { g.beginPath(); g.ellipse(176, y, 6, 9, 0, 0, 6.3); g.fill(); g.beginPath(); g.ellipse(208, y + 8, 6, 9, 0, 0, 6.3); g.fill(); }
    // clay pot
    g.beginPath(); g.moveTo(300, 28); g.lineTo(340, 28); g.moveTo(306, 30); g.bezierCurveTo(268, 56, 270, 106, 320, 108); g.bezierCurveTo(370, 106, 372, 56, 334, 30); g.stroke();
    g.beginPath(); g.moveTo(290, 72); g.lineTo(350, 72); g.stroke();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const mGeo = new THREE.BufferGeometry();
  const mPos = new Float32Array(N * 3), mCell = new Float32Array(N), mCol = new Float32Array(N * 3);
  list.forEach((h, i) => { mPos.set([h.spot.x, h.spot.y + 3.3, h.spot.z], i * 3); mCell[i] = h.type === "royal" ? 0 : h.type === "common" ? 2 : 1; });
  mGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3)); mGeo.setAttribute("aCell", new THREE.BufferAttribute(mCell, 1));
  mGeo.setAttribute("aCol", new THREE.BufferAttribute(mCol, 3).setUsage(THREE.DynamicDrawUsage));
  const markMat = new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: atlas }, uPx: { value: 500 } },
    vertexShader: /* glsl */ `attribute float aCell; attribute vec3 aCol; uniform float uPx; varying float vCell; varying vec3 vCol;
      void main(){ vCell = aCell; vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(0.95 * uPx / max(0.1, -mv.z), 6.0, 90.0); }`,
    fragmentShader: /* glsl */ `uniform sampler2D uAtlas; varying float vCell; varying vec3 vCol;
      void main(){ vec2 uv = vec2((vCell + gl_PointCoord.x) / 3.0, 1.0 - gl_PointCoord.y); float a = texture2D(uAtlas, uv).r; if (a < 0.05) discard; gl_FragColor = vec4(vCol * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const marks = new THREE.Points(mGeo, markMat);
  marks.frustumCulled = false; marks.renderOrder = 4;
  scene.add(rings, pillars, marks);
  const m4 = new THREE.Matrix4();
  list.forEach((h, i) => { rings.setMatrixAt(i, m4.makeTranslation(h.spot.x, h.spot.y + 0.07, h.spot.z)); pillars.setMatrixAt(i, m4.makeTranslation(h.spot.x, h.spot.y, h.spot.z)); });
  rings.instanceMatrix.needsUpdate = pillars.instanceMatrix.needsUpdate = true;

  const reset = () => {
    for (const h of list) {
      const dim = dimIds.includes(h.id);
      Object.assign(h, { state: dim ? "dim" : "open", hp: dim ? h.max * 0.4 : 0, guard: null, lost: false, taken: false, ties: dim ? 1 : 0, watchT: 0, hitT: -99, tiedAt: -99 });
    }
  };
  reset();

  const up = (h: House) => h.state === "sealed" || h.state === "dim";
  /** The Daily Seed's village (null: the layout's): which houses start dim, which Elders and commons swap rank. */
  const applyPlan = (p: { dim: string[]; swaps: Array<[string, string]> } | null) => {
    for (const h of list) Object.assign(h, orig.get(h.id)!);
    dimIds = p ? p.dim : DIM_HOUSES;
    for (const [a, b] of p?.swaps ?? []) {
      const ha = list.find((h) => h.id === a), hb = list.find((h) => h.id === b);
      if (!ha || !hb) continue;
      const oa = orig.get(a)!, ob = orig.get(b)!;
      Object.assign(ha, { type: ob.type, name: ob.name, souls: ob.souls, max: ob.max });
      Object.assign(hb, { type: oa.type, name: oa.name, souls: oa.souls, max: oa.max });
    }
  };
  const api = {
    applyPlan,
    list,
    get: (id: string) => list.find((h) => h.id === id) ?? null,
    reset,
    /** The house whose knot spot is within r of p. */
    near(p: THREE.Vector3, r = 2.8): House | null { let b: House | null = null, bd = r; for (const h of list) { const d = Math.hypot(h.spot.x - p.x, h.spot.z - p.z); if (d < bd) { bd = d; b = h; } } return b; },
    up,
    /** Thread to tie here now (double for a re-tie). */
    cost: (h: House) => COST[h.type] * (h.state === "broken" ? 2 : 1),
    /** Can a knot be tied here: open or broken, and the Line reaching its door lit. */
    canTie: (h: House) => (h.state === "open" || h.state === "broken") && line().litAround(h.s),
    tie(h: House, t: number) { const re = h.state === "broken"; h.state = "sealed"; h.hp = h.max; h.ties++; h.tiedAt = t; h.watchT = 0; return re; },
    /** Strike a knot (only once its guard has fallen). Returns true if it broke. */
    damage(h: House, n: number, t: number): boolean {
      if (!up(h) || (h.guard && h.guard.state !== "dead")) return false;
      h.hp -= n; h.hitT = t;
      if (h.hp <= 0) { h.hp = 0; h.state = "broken"; h.taken = false; return true; }
      return false;
    },
    /** Valin's dim knots wake when every leg from the Acacia to them is bound. Returns the houses that woke. */
    connect(): House[] {
      const woke: House[] = [];
      const L = line();
      for (const h of list) if (h.state === "dim") {
        let ok = true;
        const a = Math.min(1, h.node), b = Math.max(1, h.node);
        for (let leg = a; leg < b; leg++) if (!L.legBound(leg)) { ok = false; break; }
        if (ok) { h.state = "sealed"; h.hp = h.max; woke.push(h); }
      }
      return woke;
    },
    knots: () => list.filter(up).length,
    sealed: () => list.filter((h) => h.state === "sealed").length,
    royals: () => list.filter((h) => h.type === "royal" && up(h)).length,
    elders: () => list.filter((h) => (h.type === "elder" || h.type === "priest") && up(h)).length,
    soulsTotal: () => list.reduce((a, h) => a + h.souls, 0),
    soulsSafe: () => list.reduce((a, h) => a + (up(h) && !h.lost ? h.souls : 0), 0),
    soulsLost: () => list.reduce((a, h) => a + (h.lost ? h.souls : 0), 0),
    allSealed: () => list.every((h) => h.state === "sealed"),
    colour(h: House): string { return h.lost ? STATE_CSS.lost : h.state === "sealed" || h.state === "dim" ? (h.hp < h.max * 0.999 && h.state === "sealed" ? STATE_CSS.hurt : STATE_CSS[h.state]) : STATE_CSS[h.state]; },
    update(t: number, px: number) {
      ringMat.uniforms.uTime.value = t; pillarMat.uniforms.uTime.value = t; markMat.uniforms.uPx.value = px;
      const mc = mGeo.attributes.aCol as THREE.BufferAttribute;
      list.forEach((h, i) => {
        const hurt = h.state === "sealed" && h.hp < h.max && t - h.hitT < 6;
        const c = h.lost ? COL.broken : h.state === "open" ? COL.open : h.state === "dim" ? COL.dim : h.state === "broken" ? COL.broken : hurt ? COL.hurt : COL.sealed;
        aCol.setXYZ(i, c.r, c.g, c.b);
        aMode.setXY(i, h.state === "open" ? 0 : h.state === "dim" ? 1 : h.state === "broken" ? 4 : hurt ? 3 : 2, Math.max(0, t - h.tiedAt));
        // A struck knot's pillar pulses slowly (it blinked at 3 Hz; the owner: no fast flicker).
        // The lamp-stand's fire now marks a tied knot (src/game/lamps.ts): the pillar only flashes as it is tied and pulses
        // while it is struck.
        const pa = h.state === "sealed" ? (hurt ? 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 5)) : 0.04) * (h.lost ? 0.25 : 1) : h.state === "dim" ? 0.06 : 0;
        pCol.setXYZW(i, c.r * 1.3, c.g * 1.3, c.b * 1.3, pa + Math.exp(-Math.max(0, t - h.tiedAt) * 1.5) * 1.6);
        const mk = h.state === "open" ? 0.35 : h.state === "broken" ? 0.15 : 1.0;
        const mcol = h.taken ? COL.hurt.clone().lerp(COL.sealed, 0.5 + 0.5 * Math.sin(t * 4)) : h.type === "royal" ? new THREE.Color("#ffd36a") : h.type === "common" ? new THREE.Color("#e8b088") : new THREE.Color("#f0e0b0");
        mc.setXYZ(i, mcol.r * mk * 1.6, mcol.g * mk * 1.6, mcol.b * mk * 1.6);
      });
      aCol.needsUpdate = aMode.needsUpdate = pCol.needsUpdate = mc.needsUpdate = true;
    },
    dispose() { scene.remove(rings, pillars, marks); },
  };
  return api;
}
export type Houses = ReturnType<typeof createHouses>;
