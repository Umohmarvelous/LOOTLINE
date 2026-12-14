// Instanced levels of detail with per-instance frustum culling, plus an optional shadow caster at one fixed level.
// One InstancedMesh per level; every frame each instance goes to the level for its distance, or is skipped when its
// bounding sphere is outside the view. The caster draws all instances on SHADOW_LAYER only, so it is never seen by the
// main camera and is rendered just when the cached shadow map is refreshed (src/world/shadows.ts).
import * as THREE from "three";

export const SHADOW_LAYER = 1;

export interface LodLevel { geometry: THREE.BufferGeometry; local: THREE.Matrix4; maxDist: number }

export class LodSet {
  readonly group = new THREE.Group();
  readonly meshes: THREE.InstancedMesh[];
  readonly caster: THREE.InstancedMesh | null = null;
  private spheres: THREE.Sphere[];
  private m = new THREE.Matrix4();
  drawn = 0; // triangles drawn last update (main pass)

  constructor(
    private levels: LodLevel[],
    material: THREE.Material,
    private mats: THREE.Matrix4[],
    private colors?: THREE.Color[],
    caster?: { geometry: THREE.BufferGeometry; local: THREE.Matrix4 },
  ) {
    this.meshes = levels.map((L) => {
      const im = new THREE.InstancedMesh(L.geometry, material, Math.max(mats.length, 1));
      im.frustumCulled = false; // culled per instance below
      im.castShadow = false;
      im.receiveShadow = true;
      im.count = 0;
      if (colors) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mats.length * 3), 3);
      this.group.add(im);
      return im;
    });
    // Instance bounds from the most detailed level.
    const g0 = levels[0].geometry;
    if (!g0.boundingSphere) g0.computeBoundingSphere();
    this.spheres = mats.map((mt) => g0.boundingSphere!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(mt, levels[0].local)));
    if (caster) {
      const c = new THREE.InstancedMesh(caster.geometry, material, Math.max(mats.length, 1));
      mats.forEach((mt, i) => c.setMatrixAt(i, this.m.multiplyMatrices(mt, caster.local)));
      if (colors) colors.forEach((col, i) => c.setColorAt(i, col));
      c.castShadow = true;
      c.receiveShadow = false;
      c.layers.set(SHADOW_LAYER);
      c.computeBoundingSphere();
      this.caster = c;
      this.group.add(c);
    }
  }

  update(cameraPos: THREE.Vector3, frustum: THREE.Frustum) {
    const counts = this.meshes.map(() => 0);
    this.mats.forEach((mt, i) => {
      const s = this.spheres[i];
      if (!frustum.intersectsSphere(s)) return;
      const d = s.center.distanceTo(cameraPos) - s.radius * 0.5;
      let k = this.levels.findIndex((L) => d < L.maxDist);
      if (k < 0) k = this.levels.length - 1;
      const im = this.meshes[k], slot = counts[k]++;
      im.setMatrixAt(slot, this.m.multiplyMatrices(mt, this.levels[k].local));
      if (this.colors) im.setColorAt(slot, this.colors[i]);
    });
    this.drawn = 0;
    this.meshes.forEach((im, k) => {
      im.count = counts[k];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      const idx = im.geometry.index;
      this.drawn += counts[k] * (idx ? idx.count : im.geometry.attributes.position.count) / 3;
    });
  }
}
