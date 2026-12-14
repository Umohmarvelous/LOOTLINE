// Keyboard and mouse (BRIEF §7; the old LootLine scheme rebuilt fresh, src/game/controller.ts): WASD move, mouse look
// (pointer lock, or drag when the browser refuses the lock), Shift sprint, Space jump, C crouch (hold: prone), V first /
// third person, Esc pause, L next look. Keys are read by `code`, so the keyboard layout does not matter.
export interface Input {
  /** -1..1 on each axis: x right, y forward. */
  move(): { x: number; y: number };
  held(code: string): boolean;
  /** True once per press (consumed when read). */
  pressed(code: string): boolean;
  /** Mouse movement since the last call, in pixels. */
  takeLook(): { dx: number; dy: number };
  locked(): boolean;
  lock(): void;
  /** Test hook: hold or release a key by its code (KeyW, ShiftLeft, Space). */
  set(code: string, down: boolean): void;
}

export function createInput(canvas: HTMLCanvasElement, onUnlock: () => void): Input {
  const down = new Set<string>(), hits = new Set<string>();
  let dx = 0, dy = 0, dragging = false;
  const press = (code: string) => { if (!down.has(code)) hits.add(code); down.add(code); };
  addEventListener("keydown", (e) => {
    press(e.code);
    if (["Space", "ArrowUp", "ArrowDown", "Tab"].includes(e.code)) e.preventDefault();
  });
  addEventListener("keyup", (e) => down.delete(e.code));
  addEventListener("blur", () => down.clear());
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas || dragging) { dx += e.movementX; dy += e.movementY; }
  });
  canvas.addEventListener("mousedown", () => { dragging = document.pointerLockElement !== canvas; });
  addEventListener("mouseup", () => { dragging = false; });
  document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== canvas) onUnlock(); });
  const has = (...c: string[]) => c.some((k) => down.has(k));
  return {
    move() {
      const x = (has("KeyD", "ArrowRight") ? 1 : 0) - (has("KeyA", "ArrowLeft") ? 1 : 0);
      const y = (has("KeyW", "ArrowUp") ? 1 : 0) - (has("KeyS", "ArrowDown") ? 1 : 0);
      const n = Math.hypot(x, y) || 1;
      return { x: x / n, y: y / n };
    },
    held: (code) => down.has(code),
    pressed(code) { const h = hits.has(code); hits.delete(code); return h; },
    takeLook() { const r = { dx, dy }; dx = dy = 0; return r; },
    locked: () => document.pointerLockElement === canvas,
    lock() {
      // Some browsers return a promise that rejects (e.g. inside a frame); drag-to-look still works then.
      try { const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* drag fallback */ }
    },
    set(code, d) { if (d) press(code); else down.delete(code); },
  };
}
