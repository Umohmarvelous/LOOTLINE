import * as THREE from "three";

/**
 * Where a hit came from (owner, 16 Dec, image 8): a red arc round the middle of the screen with a pointer toward
 * the attacker. Each arc keeps pointing at the place the blow came from as he turns, and fades in ~1.6 s.
 */
export function createHitArc(camera: THREE.Camera) {
  const el = document.createElement("div");
  el.id = "hitarc";
  el.innerHTML = `<style>
    #hitarc{position:fixed;left:50%;top:50%;width:0;height:0;z-index:11;pointer-events:none}
    #hitarc .a{position:absolute;left:-170px;top:-170px;width:340px;height:340px;transform-origin:50% 50%;will-change:transform,opacity}
    #hitarc svg{width:100%;height:100%;overflow:visible;filter:drop-shadow(0 0 6px rgba(255,30,20,.85))}
  </style>`;
  document.body.appendChild(el);
  const R = 150, half = 26; // radius (px) and half-width of the arc (degrees)
  const pt = (deg: number, r: number) => { const a = THREE.MathUtils.degToRad(deg - 90); return `${(170 + Math.cos(a) * r).toFixed(1)} ${(170 + Math.sin(a) * r).toFixed(1)}`; };
  const svg = `<svg viewBox="0 0 340 340"><defs><linearGradient id="hag" x1="0" x2="1"><stop offset="0" stop-color="#ff2a1a" stop-opacity="0"/><stop offset=".5" stop-color="#ff2a1a"/><stop offset="1" stop-color="#ff2a1a" stop-opacity="0"/></linearGradient></defs>
    <path d="M ${pt(-half, R)} A ${R} ${R} 0 0 1 ${pt(half, R)}" fill="none" stroke="url(#hag)" stroke-width="9" stroke-linecap="round"/>
    <path d="M ${pt(-half * 0.8, R - 7)} A ${R - 7} ${R - 7} 0 0 1 ${pt(half * 0.8, R - 7)}" fill="none" stroke="#8a0d08" stroke-opacity=".7" stroke-width="3"/>
    <path d="M ${pt(0, R + 24)} L ${pt(-5, R + 9)} L ${pt(5, R + 9)} Z" fill="#ff3a24"/></svg>`;
  const live: Array<{ el: HTMLDivElement; from: THREE.Vector3; t: number; k: number }> = [];
  const fwd = new THREE.Vector3(), d = new THREE.Vector3();
  return {
    /** A hit of strength k (0..1) from a world point. */
    add(from: THREE.Vector3, k: number) {
      // A second blow from nearly the same place refreshes its arc rather than stacking.
      const near = live.find((h) => h.from.distanceToSquared(from) < 4);
      if (near) { near.t = 0; near.k = Math.max(near.k, k); return; }
      const a = document.createElement("div"); a.className = "a"; a.innerHTML = svg; el.appendChild(a);
      live.push({ el: a, from: from.clone(), t: 0, k });
      if (live.length > 6) { live.shift()!.el.remove(); }
    },
    update(dt: number) {
      if (!live.length) return;
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      for (let i = live.length - 1; i >= 0; i--) {
        const h = live[i]; h.t += dt;
        if (h.t > 1.6) { h.el.remove(); live.splice(i, 1); continue; }
        d.copy(h.from).sub(camera.position); d.y = 0; d.normalize();
        const x = d.x * -fwd.z + d.z * fwd.x, y = d.dot(fwd); // right, ahead
        const ang = THREE.MathUtils.radToDeg(Math.atan2(x, y));
        const fade = h.t < 0.08 ? h.t / 0.08 : 1 - THREE.MathUtils.smoothstep(h.t, 0.7, 1.6);
        const s = 1 + 0.12 * Math.max(0, 1 - h.t * 6);
        h.el.style.transform = `rotate(${ang.toFixed(1)}deg) scale(${s.toFixed(3)})`;
        h.el.style.opacity = (fade * (0.55 + 0.45 * Math.min(1, h.k * 4))).toFixed(3);
      }
    },
    clear() { for (const h of live) h.el.remove(); live.length = 0; },
  };
}
