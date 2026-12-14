// Ajire's movement and camera, written fresh for this game (14 Dec). The owner asked for the controls of the old LootLine
// game; the jam bans its code ("code from a previous game that makes it that game ... finished systems"), but allows
// reusing "an idea or a mechanic". So this rebuilds the same scheme and feel from its tuning, in new code:
//   run 6 m/s with a full push; Shift sprints at 9 m/s while 4.5 s of stamina lasts (refills after 0.8 s off it);
//   pushing back while the camera looks ahead backpedals, facing forward, at 0.6 of the pace and never sprints;
//   brakes harder than it accelerates (28 vs 18 m/s²); Space jumps 2.0 m (gravity 36 m/s²), weak steering in the air;
//   C crouches (1.5 m/s), held for 0.35 s goes prone (0.5 m/s); C while sprinting slides 0.95 s, a little faster than the
//   sprint, without steering; V switches third person (65°, 2.5 m back, 0.5 m shoulder, 0.35 m above the eye) and first person (75°);
//   pitch ±60°, the view chases the mouse a little for smoothness; eye at 1.6 / 1.05 / 0.45 m by stance.
import * as THREE from "three";

export const MOVE = {
  run: 6, sprint: 9, back: 0.6, backAt: 1.95, crouch: 1.5, prone: 0.5, accel: 18, decel: 28, airAccel: 4,
  gravity: 36, jumpHeight: 2.0, sprintFor: 4.5, sprintRefill: 3.2, refillDelay: 0.8, sprintMin: 0.2,
  slideTime: 0.95, slideBoost: 1.08, proneHold: 0.35,
  eye: [1.6, 1.05, 0.45], shoulder: 0.5, lift: 0.35, dist: 2.5, fov3: 65, fov1: 75, pitchMax: (60 * Math.PI) / 180,
};

export type Stance = 0 | 1 | 2; // standing, crouching, prone

export interface Pose { speed: number; stance: Stance; air: boolean; slide: number; back: boolean }

export interface ControllerIO {
  move(): { x: number; y: number };
  held(code: string): boolean;
  pressed(code: string): boolean; // once per press
}

/** Walk physics on a height field with round obstacles; the caller supplies how to move against the world. */
export class Controller {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();          // x, z ground velocity; y vertical
  facing = 0;                         // body yaw (rad), 0 = +Z
  yaw = 0; pitch = 0.12;              // camera aim (wanted)
  viewYaw = 0; viewPitch = 0.12;      // camera aim (shown, chasing)
  stance: Stance = 0;
  firstPerson = false;
  stamina: number = MOVE.sprintFor;
  private sinceSprint = 99;
  private crouchHeld = 0;
  private slideT = -1;
  private slideDir = new THREE.Vector2();
  private grounded = true;
  private eyeY: number = MOVE.eye[0];

  constructor(private ground: (x: number, z: number) => number, private moveTo: (dx: number, dz: number) => void) {}

  aim(dx: number, dy: number, sens: number) {
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * sens, -MOVE.pitchMax, MOVE.pitchMax);
  }

  update(io: ControllerIO, dt: number): Pose {
    // View: chase the wanted aim quickly (a calm smoothing, not a lag).
    const k = 1 - Math.exp(-dt * 28);
    let dyaw = this.yaw - this.viewYaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.viewYaw += dyaw * k; this.viewPitch += (this.pitch - this.viewPitch) * k;
    if (io.pressed("KeyV")) this.firstPerson = !this.firstPerson;

    const m = io.move();
    const push = Math.min(1, Math.hypot(m.x, m.y));
    const fwd = new THREE.Vector2(-Math.sin(this.yaw), -Math.cos(this.yaw)), right = new THREE.Vector2(Math.cos(this.yaw), -Math.sin(this.yaw));
    const dir = new THREE.Vector2().addScaledVector(fwd, m.y).addScaledVector(right, m.x);
    if (dir.lengthSq() > 0) dir.normalize();
    // Backpedal: pushing away from where the camera looks keeps the body facing the camera's way.
    const camFacing = Math.atan2(fwd.x, fwd.y);
    const away = dir.lengthSq() > 0 ? Math.abs(Math.atan2(Math.sin(Math.atan2(dir.x, dir.y) - camFacing), Math.cos(Math.atan2(dir.x, dir.y) - camFacing))) : 0;
    const back = push > 0 && away > MOVE.backAt;

    // Stance: tap C crouch / stand; hold C → prone. C while sprinting → slide.
    const sprintWanted = io.held("ShiftLeft") || io.held("ShiftRight");
    const speedNow = Math.hypot(this.vel.x, this.vel.z);
    if (io.pressed("KeyC")) {
      if (this.grounded && sprintWanted && speedNow > MOVE.run && this.slideT < 0) {
        this.slideT = 0; this.slideDir.set(this.vel.x, this.vel.z).normalize(); this.stance = 1;
      } else this.stance = this.stance === 0 ? 1 : 0;
      this.crouchHeld = 0;
    }
    if (io.held("KeyC")) { this.crouchHeld += dt; if (this.crouchHeld > MOVE.proneHold && this.slideT < 0) this.stance = 2; }
    // Jump: from standing or crouching (stands you up), not prone, not mid-slide.
    if (io.pressed("Space") && this.grounded && this.stance !== 2) {
      this.vel.y = Math.sqrt(2 * MOVE.gravity * MOVE.jumpHeight);
      this.grounded = false; this.stance = 0; this.slideT = -1;
    }

    // Sprint stamina.
    const canSprint = this.stance === 0 && !back && push > 0.5 && this.stamina > MOVE.sprintMin * MOVE.sprintFor * (this.sinceSprint < 0.05 ? 0 : 1);
    const sprinting = sprintWanted && canSprint && this.grounded && this.slideT < 0;
    if (sprinting) { this.stamina = Math.max(0, this.stamina - dt); this.sinceSprint = 0; }
    else { this.sinceSprint += dt; if (this.sinceSprint > MOVE.refillDelay) this.stamina = Math.min(MOVE.sprintFor, this.stamina + dt * (MOVE.sprintFor / MOVE.sprintRefill)); }

    // Ground velocity.
    let slide = -1;
    if (this.slideT >= 0) {
      this.slideT += dt / MOVE.slideTime;
      const v = THREE.MathUtils.lerp(MOVE.sprint * MOVE.slideBoost, MOVE.crouch, this.slideT * this.slideT);
      this.vel.x = this.slideDir.x * v; this.vel.z = this.slideDir.y * v;
      slide = this.slideT;
      if (this.slideT >= 1) { this.slideT = -1; this.stance = sprintWanted ? 0 : 1; }
    } else {
      const top = this.stance === 2 ? MOVE.prone : this.stance === 1 ? MOVE.crouch : sprinting ? MOVE.sprint : MOVE.run;
      const goal = dir.clone().multiplyScalar(top * push * (back ? MOVE.back : 1));
      const cur = new THREE.Vector2(this.vel.x, this.vel.z);
      const diff = goal.clone().sub(cur);
      const rate = this.grounded ? (goal.lengthSq() < cur.lengthSq() ? MOVE.decel : MOVE.accel) : MOVE.airAccel;
      const step = rate * dt;
      if (diff.length() <= step) cur.copy(goal); else cur.addScaledVector(diff.normalize(), step);
      this.vel.x = cur.x; this.vel.z = cur.y;
    }
    this.moveTo(this.vel.x * dt, this.vel.z * dt);

    // Vertical: gravity in the air, feet on the ground otherwise (smoothed over the 1 m height grid).
    const h = this.ground(this.pos.x, this.pos.z);
    if (!this.grounded) {
      this.vel.y -= MOVE.gravity * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= h) { this.pos.y = h; this.vel.y = 0; this.grounded = true; }
    } else {
      if (h < this.pos.y - 0.6) { this.grounded = false; this.vel.y = 0; } // walked off a drop: fall
      else this.pos.y += (h - this.pos.y) * Math.min(1, dt * 20);
    }

    // Facing: the way he moves; backpedalling and first person face the camera's way.
    const gs = Math.hypot(this.vel.x, this.vel.z);
    let wantFace = this.facing;
    if (this.firstPerson || back) wantFace = camFacing;
    else if (this.slideT >= 0) wantFace = Math.atan2(this.slideDir.x, this.slideDir.y);
    else if (gs > 0.3) wantFace = Math.atan2(this.vel.x, this.vel.z);
    let df = wantFace - this.facing; df = Math.atan2(Math.sin(df), Math.cos(df));
    this.facing += df * Math.min(1, dt * 12);

    this.eyeY += (MOVE.eye[this.stance] - this.eyeY) * Math.min(1, dt * 10);
    return { speed: gs, stance: this.stance, air: !this.grounded, slide, back };
  }

  /** Where the camera goes this frame (before pulling in for obstacles): eye target, look direction, wanted distance, FOV. */
  view() {
    const look = new THREE.Vector3(-Math.sin(this.viewYaw) * Math.cos(this.viewPitch), -Math.sin(this.viewPitch), -Math.cos(this.viewYaw) * Math.cos(this.viewPitch));
    const right = new THREE.Vector3(Math.cos(this.viewYaw), 0, -Math.sin(this.viewYaw));
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.eyeY, this.pos.z);
    if (this.firstPerson) return { target: eye.addScaledVector(look, 0.15), look, dist: 0, fov: MOVE.fov1 };
    // Third person sits a little above the eye (owner, 14 Dec: "move the camera to the top a little").
    eye.y += MOVE.lift;
    return { target: eye.addScaledVector(right, MOVE.shoulder), look, dist: MOVE.dist, fov: MOVE.fov3 };
  }
}
